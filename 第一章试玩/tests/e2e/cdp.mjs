import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

export function findChromeBinary() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`No Chrome binary found in candidates: ${CHROME_CANDIDATES.join(', ')}`);
}

const KEY_CODES = {
  KeyW: { key: 'w', code: 'KeyW', keyCode: 87 },
  KeyA: { key: 'a', code: 'KeyA', keyCode: 65 },
  KeyS: { key: 's', code: 'KeyS', keyCode: 83 },
  KeyD: { key: 'd', code: 'KeyD', keyCode: 68 },
  KeyE: { key: 'e', code: 'KeyE', keyCode: 69 },
  KeyB: { key: 'b', code: 'KeyB', keyCode: 66 },
  KeyJ: { key: 'j', code: 'KeyJ', keyCode: 74 },
  KeyM: { key: 'm', code: 'KeyM', keyCode: 77 },
  KeyC: { key: 'c', code: 'KeyC', keyCode: 67 },
  KeyQ: { key: 'q', code: 'KeyQ', keyCode: 81 },
  Digit1: { key: '1', code: 'Digit1', keyCode: 49 },
  Digit2: { key: '2', code: 'Digit2', keyCode: 50 },
  Digit3: { key: '3', code: 'Digit3', keyCode: 51 },
  Digit4: { key: '4', code: 'Digit4', keyCode: 52 },
  Digit5: { key: '5', code: 'Digit5', keyCode: 53 },
  ShiftLeft: { key: 'Shift', code: 'ShiftLeft', keyCode: 16 },
  Tab: { key: 'Tab', code: 'Tab', keyCode: 9 },
  Escape: { key: 'Escape', code: 'Escape', keyCode: 27 },
  Space: { key: ' ', code: 'Space', keyCode: 32 },
  Enter: { key: 'Enter', code: 'Enter', keyCode: 13 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  Backspace: { key: 'Backspace', code: 'Backspace', keyCode: 8 },
};

export async function launchBrowser({
  width = 1280,
  height = 720,
  disableWebGL = false,
  extraArgs = [],
} = {}) {
  const chromeBin = findChromeBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ch1-qa-chrome-'));

  const isHeadlessShell = path.basename(chromeBin).includes('headless-shell');
  const args = [
    isHeadlessShell ? '--headless' : '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-extensions',
    '--disable-sync',
    '--disable-gpu-sandbox',
    '--mute-audio',
    `--window-size=${width},${height}`,
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    ...(disableWebGL ? ['--disable-webgl', '--disable-webgl2'] : []),
    ...extraArgs,
    'about:blank',
  ];

  const proc = spawn(chromeBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';

  const wsBrowserUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Chrome launch timeout. stderr:\n${stderr}`));
    }, 12000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}). stderr:\n${stderr}`));
    });
  });

  const debugPort = new URL(wsBrowserUrl).port;
  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page');
  if (!pageTarget?.webSocketDebuggerUrl) {
    throw new Error('Could not locate Chrome page target WebSocket URL');
  }

  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const eventListeners = new Map();

  const consoleErrors = [];
  const pageErrors = [];
  const networkFailures = [];
  const requestUrls = new Map();

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id) {
      const handler = pending.get(msg.id);
      if (handler) {
        pending.delete(msg.id);
        if (msg.error) {
          handler.reject(new Error(`CDP ${handler.method} error: ${msg.error.message}`));
        } else {
          handler.resolve(msg.result);
        }
      }
      return;
    }
    if (msg.method) {
      if (msg.method === 'Runtime.consoleAPICalled') {
        const { type, args: cArgs = [] } = msg.params;
        if (type === 'error') {
          const text = cArgs
            .map((a) => a.value ?? a.description ?? a.type)
            .join(' ');
          consoleErrors.push(text);
        }
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        const text = d?.exception?.description || d?.text || JSON.stringify(d);
        pageErrors.push(text);
      } else if (msg.method === 'Network.requestWillBeSent') {
        requestUrls.set(msg.params.requestId, msg.params.request?.url || '');
      } else if (msg.method === 'Network.loadingFailed') {
        const url = requestUrls.get(msg.params.requestId) || '';
        if (!msg.params.canceled) {
          networkFailures.push({
            url,
            errorText: msg.params.errorText,
            type: msg.params.type,
          });
        }
      } else if (msg.method === 'Network.responseReceived') {
        const resp = msg.params.response;
        if (resp && resp.status >= 400) {
          networkFailures.push({
            url: resp.url,
            status: resp.status,
            statusText: resp.statusText,
          });
        }
      }

      const listeners = eventListeners.get(msg.method);
      if (listeners) {
        for (const fn of [...listeners]) fn(msg.params);
      }
    }
  });

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject, method });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  function on(method, fn) {
    if (!eventListeners.has(method)) eventListeners.set(method, new Set());
    eventListeners.get(method).add(fn);
    return () => eventListeners.get(method)?.delete(fn);
  }

  await send('Page.enable');
  await send('Page.bringToFront').catch(() => {});
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  await send('Runtime.enable');
  await send('Network.enable');
  await send('DOM.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });

  async function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function goto(url, { waitUntilLoadMs = 10000 } = {}) {
    let loaded = false;
    const off = on('Page.loadEventFired', () => {
      loaded = true;
    });
    await send('Page.navigate', { url });
    const deadline = Date.now() + waitUntilLoadMs;
    while (!loaded && Date.now() < deadline) {
      await sleep(40);
    }
    off();
    if (!loaded) {
      throw new Error(`Page load timeout for ${url}`);
    }
    await sleep(150);
  }

  async function evaluate(fnOrExpr, arg = undefined) {
    const expression =
      typeof fnOrExpr === 'function'
        ? `(${fnOrExpr.toString()})(${arg === undefined ? '' : JSON.stringify(arg)})`
        : String(fnOrExpr);
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const msg =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        'Evaluate exception';
      throw new Error(msg);
    }
    return res.result?.value;
  }

  async function waitForFn(fnOrExpr, { timeout = 10000, interval = 50, label = 'condition' } = {}, arg = undefined) {
    const deadline = Date.now() + timeout;
    let lastVal = null;
    while (Date.now() < deadline) {
      lastVal = await evaluate(fnOrExpr, arg);
      if (lastVal) return lastVal;
      await sleep(interval);
    }
    throw new Error(`Timed out waiting for ${label} (last=${JSON.stringify(lastVal)})`);
  }

  async function waitForTestId(testId, opts = {}) {
    return waitForFn(
      (id) => {
        const el = document.querySelector(`[data-testid="${id}"]`);
        if (!el) return false;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
          return false;
        }
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      },
      { label: `[data-testid="${testId}"]`, ...opts },
      testId,
    );
  }

  async function getElementCenter(selector) {
    return evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return null;
      return {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        rect: { left: r.left, top: r.top, width: r.width, height: r.height },
      };
    }, selector);
  }

  async function clickPoint(x, y, button = 'left') {
    const btnMask = button === 'right' ? 2 : 1;
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x,
      y,
      button: 'none',
    });
    await send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button,
      buttons: btnMask,
      clickCount: 1,
    });
    await send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button,
      buttons: 0,
      clickCount: 1,
    });
  }

  async function clickSelector(selector, { timeout = 6000 } = {}) {
    await waitForFn(
      (sel) => {
        const el = document.querySelector(sel);
        if (!el) return false;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      },
      { timeout, label: `clickable ${selector}` },
      selector,
    );
    // Scroll element into view inside scrollable containers (e.g. bag grid, craft list, shop)
    await evaluate((sel) => {
      const el = document.querySelector(sel);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
    }, selector);
    // Wait for element bounding box to stabilize (e.g. CSS ui-fade-up entrance animation)
    let center = await getElementCenter(selector);
    const stabEnd = Date.now() + 500;
    while (center && Date.now() < stabEnd) {
      await sleep(35);
      const next = await getElementCenter(selector);
      if (next && Math.abs(next.x - center.x) < 0.5 && Math.abs(next.y - center.y) < 0.5) {
        center = next;
        break;
      }
      center = next;
    }
    if (!center) throw new Error(`Element not visible for click: ${selector}`);
    await clickPoint(center.x, center.y, 'left');
    await sleep(80);
  }

  async function clickTestId(testId, opts = {}) {
    return clickSelector(`[data-testid="${testId}"]`, opts);
  }

  async function setInputValue(testId, value) {
    await waitForTestId(testId);
    await evaluate(
      ({ id, val }) => {
        const el = document.querySelector(`[data-testid="${id}"]`);
        if (!el) throw new Error(`Input not found: ${id}`);
        el.focus();
        const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        proto?.set?.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      },
      { id: testId, val: value },
    );
    await sleep(60);
  }

  async function keyDown(codeName) {
    const info = KEY_CODES[codeName] || { key: codeName, code: codeName, keyCode: 0 };
    await send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: info.key,
      code: info.code,
      windowsVirtualKeyCode: info.keyCode,
      nativeVirtualKeyCode: info.keyCode,
    });
  }

  async function keyUp(codeName) {
    const info = KEY_CODES[codeName] || { key: codeName, code: codeName, keyCode: 0 };
    await send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: info.key,
      code: info.code,
      windowsVirtualKeyCode: info.keyCode,
      nativeVirtualKeyCode: info.keyCode,
    });
  }

  async function pressKey(codeName, holdMs = 40) {
    await keyDown(codeName);
    await sleep(holdMs);
    await keyUp(codeName);
    await sleep(50);
  }

  async function holdKey(codeName, ms) {
    await keyDown(codeName);
    await sleep(ms);
    await keyUp(codeName);
    await sleep(50);
  }

  async function screenshot(filePath) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const { data } = await send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
    });
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
    return filePath;
  }

  function clearErrorBuffers() {
    consoleErrors.length = 0;
    pageErrors.length = 0;
    networkFailures.length = 0;
  }

  function getErrors() {
    return {
      consoleErrors: [...consoleErrors],
      pageErrors: [...pageErrors],
      networkFailures: [...networkFailures],
    };
  }

  async function close() {
    try {
      ws.close();
    } catch {
      // ignore
    }
    try {
      proc.kill('SIGKILL');
    } catch {
      // ignore
    }
    await new Promise((r) => {
      if (proc.exitCode !== null || proc.signalCode !== null) return r();
      proc.once('exit', r);
      setTimeout(r, 1500);
    });
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 80 });
    } catch {
      // ignore transient child-process lock during tmpdir cleanup
    }
  }

  return {
    send,
    goto,
    evaluate,
    waitForFn,
    waitForTestId,
    getElementCenter,
    clickPoint,
    clickSelector,
    clickTestId,
    setInputValue,
    keyDown,
    keyUp,
    pressKey,
    holdKey,
    sleep,
    screenshot,
    clearErrorBuffers,
    getErrors,
    close,
  };
}
