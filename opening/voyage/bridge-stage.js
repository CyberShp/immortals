// B 横向手绘 · 村南吊桥可玩实机场景。
// 沿用 bridge-view.js 的 1672x941 逻辑坐标系、19% 远山视差与脚夫避让规则，
// 使用纯 Canvas 2D 绘制以兼容所有环境（含禁用 WebGL2）。
import { drawWalker } from '../portrait.js';
import { stitchedCuff } from '../play/keepsakes.js';
import { decodePlayAssets, getPlayImage } from '../play/stage.js';
import {
  BRIDGE_SPAN,
  BRIDGE_START,
  BRIDGE_VIEW_H,
  BRIDGE_VIEW_W,
  createBridgeCrossing,
  deckY,
} from './bridge-view.js';

export const BRIDGE_UI = {
  location: '初二 · 村南吊桥',
  returnBtn: '回村口',
  intro: '左右走过吊桥，脚夫会错身让道。',
  endHint: '云海苍茫，下山请回村口走山道。',
};

const LEAF_COLORS = ['#c44414', '#da3911', '#e66a26'];

export async function mountBridgeStage(
  el,
  save,
  { sound = () => {}, settings = {}, onReturn = () => {} } = {},
) {
  await decodePlayAssets(['village-cast']);
  const porterSheet = getPlayImage('village-cast');
  const bridge = createBridgeCrossing();
  bridge.enterFromD(
    {
      age: 15,
      look: save.look,
      packedBag: !!(save.state?.rice || save.b === 1),
      worldTicks: '0',
    },
    'north',
  );

  const host = document.createElement('div');
  host.className =
    'morning' +
    (settings.large ? ' day-large' : '') +
    (settings.contrast ? ' day-contrast' : '');
  host.dataset.mode = 'bridge';
  host.innerHTML = `
    <canvas class="day-canvas" aria-label="村南吊桥，左右行走或点桥面"></canvas>
    <div class="day-location">${BRIDGE_UI.location}</div>
    <div class="day-bottom">
      <div class="day-say" role="status">${BRIDGE_UI.intro}</div>
      <div class="day-controls">
        <button type="button" class="day-back">${BRIDGE_UI.returnBtn}</button>
      </div>
    </div>`;
  el.replaceChildren(host);

  const screen = host.querySelector('.day-canvas');
  const sayEl = host.querySelector('.day-say');
  const backBtn = host.querySelector('.day-back');
  const ctx = screen.getContext('2d');
  const listeners = new AbortController();
  const keys = new Set();
  const on = (target, type, fn) =>
    target.addEventListener(type, fn, { signal: listeners.signal });

  let frameId = 0;
  let closed = false;
  let clock = 0;
  let foot = 0;
  let lastX = bridge.state().x;
  let warnedEnd = false;
  let lastW = 0;
  let lastH = 0;
  let scale = 1;
  let offX = 0;
  let offY = 0;

  function fit() {
    const w = screen.clientWidth || BRIDGE_VIEW_W;
    const h = screen.clientHeight || BRIDGE_VIEW_H;
    if (w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.65);
    screen.width = Math.round(w * ratio);
    screen.height = Math.round(h * ratio);
    scale = Math.max(w / BRIDGE_VIEW_W, h / BRIDGE_VIEW_H);
    offX = (w - BRIDGE_VIEW_W * scale) / 2;
    offY = (h - BRIDGE_VIEW_H * scale) / 2;
  }

  function finish() {
    if (closed) return;
    closed = true;
    sound('back');
    const result = bridge.exitToD();
    cleanup();
    onReturn(result);
  }

  function drawSkyAndMountains(farTx, farTy, zoom) {
    // 暮色青碧天空渐变
    const grad = ctx.createLinearGradient(0, 0, 0, BRIDGE_VIEW_H);
    grad.addColorStop(0, '#5a8f9a');
    grad.addColorStop(0.45, '#b8d1c9');
    grad.addColorStop(1, '#31585c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, BRIDGE_VIEW_W, BRIDGE_VIEW_H);

    // 远山云海（19% 视差平移）
    ctx.save();
    ctx.translate(farTx, farTy);
    ctx.scale(zoom, zoom);

    ctx.fillStyle = '#6c9798';
    ctx.beginPath();
    ctx.moveTo(-200, 650);
    ctx.lineTo(180, 320);
    ctx.lineTo(480, 460);
    ctx.lineTo(860, 220);
    ctx.lineTo(1260, 410);
    ctx.lineTo(1560, 280);
    ctx.lineTo(1920, 620);
    ctx.lineTo(1920, 960);
    ctx.lineTo(-200, 960);
    ctx.closePath();
    ctx.fill();

    // 瀑布水雾
    ctx.fillStyle = '#d7efea88';
    ctx.fillRect(822, 340, 28, 380);
    ctx.fillStyle = '#effaf7cc';
    for (let i = 0; i < 16; i++) {
      const p = (i * 0.17 + clock * (settings.motion === false ? 0 : 0.4)) % 1;
      ctx.fillRect(826 + ((i * 7) % 18), 340 + p * 360, 4, 24);
    }

    // 中层秋林山脊
    ctx.fillStyle = '#3d6361';
    ctx.beginPath();
    ctx.moveTo(-200, 740);
    ctx.lineTo(240, 500);
    ctx.lineTo(660, 610);
    ctx.lineTo(1060, 490);
    ctx.lineTo(1480, 590);
    ctx.lineTo(1920, 520);
    ctx.lineTo(1920, 980);
    ctx.lineTo(-200, 980);
    ctx.closePath();
    ctx.fill();

    // 云海薄雾
    ctx.fillStyle = '#e7f2f055';
    for (let i = 0; i < 6; i++) {
      const drift =
        settings.motion === false ? 0 : ((clock * 14 + i * 310) % 2100) - 200;
      ctx.beginPath();
      ctx.ellipse(drift, 460 + (i % 3) * 85, 220, 28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBridgeAndActors(st) {
    const { zoom, foreground } = st.layers;
    ctx.save();
    ctx.translate(foreground.tx, foreground.ty);
    ctx.scale(zoom, zoom);

    // 悬索主缆（后侧）
    ctx.strokeStyle = '#3b241d';
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let x = 350; x <= 1610; x += 40) {
      const y = deckY(x) - 86;
      if (x === 350) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 两岸石墩
    ctx.fillStyle = '#6f6c68';
    ctx.fillRect(0, 446, 396, 510);
    ctx.fillRect(1564, 412, 240, 540);
    ctx.fillStyle = '#a89f92';
    ctx.fillRect(360, 420, 38, 160);
    ctx.fillRect(1564, 386, 38, 170);

    // 桥面木板（沿 deckY 曲线逐块铺设）
    for (let x = BRIDGE_START; x <= BRIDGE_START + BRIDGE_SPAN; x += 26) {
      const y = deckY(x);
      ctx.fillStyle = '#281628';
      ctx.fillRect(x - 1, y - 2, 24, 18);
      ctx.fillStyle = x % 52 === 0 ? '#a86939' : '#965a2e';
      ctx.fillRect(x, y, 22, 14);
      ctx.fillStyle = '#e5b76b';
      ctx.fillRect(x + 1, y + 1, 20, 3);
    }

    // 脚夫（靠近时自动向后让开 lane）
    const px = st.porter.x;
    const py = deckY(px) - st.porter.lane * 16;
    const pFrame = Math.floor(clock * 6) % 5;
    if (porterSheet) {
      ctx.save();
      ctx.translate(px, py);
      if (st.porter.facing > 0) ctx.scale(-1, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(porterSheet, pFrame * 224, 2 * 192, 224, 192, -112, -166, 224, 192);
      ctx.restore();
    }

    // 主角
    const hx = st.x;
    const hy = st.y + st.porter.lane * 4;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.fillStyle = '#28162855';
    ctx.beginPath();
    ctx.ellipse(0, 2, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    drawWalker(ctx, save.look, 0, 0, 150, st.walking ? foot : 0, st.facing);
    if (save.family === 0 && save.b === 1) {
      const step = st.walking ? Math.round((foot * 8) / Math.PI) % 16 : -1;
      stitchedCuff(ctx, step, st.facing, 150);
    }
    ctx.restore();

    // 近侧吊桥扶绳（覆盖在人物前形成遮挡）
    ctx.strokeStyle = '#281628';
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let x = 350; x <= 1610; x += 30) {
      const y = deckY(x) - 54;
      if (x === 350) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = '#c99352';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 飘落红枫叶
    if (settings.motion !== false) {
      for (let i = 0; i < 10; i++) {
        const k = (clock * 0.09 + i * 0.17) % 1;
        const lx = 180 + ((i * 193) % 1300) + Math.sin(clock * 2 + i) * 28;
        const ly = -20 + k * 960;
        ctx.fillStyle = LEAF_COLORS[i % LEAF_COLORS.length];
        ctx.fillRect(lx, ly, 10, 6);
      }
    }
    ctx.restore();
  }

  let prev = performance.now();
  function tick(now) {
    if (closed) return;
    const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000));
    prev = now;
    clock += dt;
    fit();

    let dir = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) dir -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) dir += 1;

    const st = bridge.move(dir, dt, 0.25);
    bridge.stepTraffic(dt);
    const moved = Math.abs(st.x - lastX);
    if (moved > 0.01) {
      foot = (foot + (moved / 115) * Math.PI * 2) % (Math.PI * 2);
      lastX = st.x;
    }

    if (st.t >= 0.96 && !warnedEnd) {
      sayEl.textContent = BRIDGE_UI.endHint;
      warnedEnd = true;
    } else if (st.t < 0.9 && warnedEnd) {
      sayEl.textContent = BRIDGE_UI.intro;
      warnedEnd = false;
    }

    const ratio = screen.width / (lastW || BRIDGE_VIEW_W);
    ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * offX, ratio * offY);
    drawSkyAndMountains(
      st.layers.farMountains.tx,
      st.layers.farMountains.ty,
      st.layers.zoom,
    );
    drawBridgeAndActors(st);

    frameId = requestAnimationFrame(tick);
  }

  on(screen, 'pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const r = screen.getBoundingClientRect();
    const wx = (e.clientX - r.left - offX) / scale;
    const st = bridge.state();
    const worldX = (wx - st.layers.foreground.tx) / st.layers.zoom;
    bridge.setTargetX(worldX);
    sound('click');
  });
  on(window, 'keydown', (e) => {
    if (e.code === 'Escape') {
      finish();
      e.preventDefault();
    } else if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) {
      keys.add(e.code);
      e.preventDefault();
    }
  });
  on(window, 'keyup', (e) => keys.delete(e.code));
  on(window, 'blur', () => keys.clear());
  on(backBtn, 'click', finish);

  frameId = requestAnimationFrame(tick);

  function cleanup() {
    closed = true;
    cancelAnimationFrame(frameId);
    listeners.abort();
    host.remove();
  }
  return cleanup;
}
