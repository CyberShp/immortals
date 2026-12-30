import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser } from './cdp.mjs';
import { formatClockLabel } from '../../src/core/clock.js';
import { auditPageUiRules } from '../verify-ui-rules.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const OFFLINE_HTML = path.join(PROJECT_ROOT, 'output', '第一章试玩.html');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safeRel = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(rootDir, safeRel === '/' ? 'index.html' : safeRel);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}/`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function openCityCreation(browser) {
  await browser.clickTestId('menu-new-game');
  await browser.waitForTestId('screen-creation');
  await browser.clickTestId('creation-home-city');
  await browser.clickTestId('creation-past-sword');
  await browser.waitForTestId('creation-confirm');
}

async function assertStyledButton(browser, selector, desc) {
  const info = await browser.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { found: false };
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const bgAlphaMatch = st.backgroundColor.match(/rgba?\([^,]+,[^,]+,[^,]+(?:,\s*([\d.]+))?\)/);
    const bgAlpha = bgAlphaMatch ? (bgAlphaMatch[1] !== undefined ? parseFloat(bgAlphaMatch[1]) : 1) : 0;
    const hasBg = bgAlpha > 0.05 || (st.backgroundImage && st.backgroundImage !== 'none');
    const borderW = parseFloat(st.borderTopWidth) || parseFloat(st.borderBottomWidth) || 0;
    return {
      found: true,
      visible: r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden',
      hasBg,
      borderW,
      bg: st.backgroundColor,
      bgImg: st.backgroundImage.slice(0, 48),
      border: st.borderTop,
    };
  }, selector);
  assert(info.found && info.visible, `[Style Guard] ${desc} (${selector}) missing or hidden: ${JSON.stringify(info)}`);
  assert(
    info.hasBg && info.borderW > 0,
    `[Style Guard #15-1] ${desc} (${selector}) lost lacquer/button styling: ${JSON.stringify(info)}`,
  );
}

async function getDebugState(browser) {
  return browser.evaluate(() => window.__CHAPTER1_DEBUG__?.getState?.() ?? null);
}

async function getHotspots(browser) {
  return browser.evaluate(() => window.__CHAPTER1_DEBUG__?.getHotspotsScreen?.() ?? []);
}

async function getPortals(browser) {
  return browser.evaluate(() => window.__CHAPTER1_DEBUG__?.getPortalsScreen?.() ?? []);
}

async function waitForBoot(browser) {
  await browser.waitForFn(
    () => Boolean(window.__CHAPTER1_DEBUG__?.isBooted?.()),
    { timeout: 15000, label: 'window.__CHAPTER1_DEBUG__.isBooted()' },
  );
  await browser.sleep(150);
}

async function walkNearWorldPoint(browser, targetX, targetY, { maxMs = 4500, stopOnDialog = false, stopOnScene = null } = {}) {
  const pt = await browser.evaluate(
    ({ x, y }) => window.__CHAPTER1_DEBUG__.worldToClient(x, y),
    { x: targetX, y: targetY },
  );
  await browser.clickPoint(pt.x, pt.y, 'left');

  const deadline = Date.now() + maxMs;
  while (Date.now() < deadline) {
    const st = await getDebugState(browser);
    if (stopOnDialog && (st?.activeDialog || st?.openPanel)) return true;
    if (stopOnScene && st?.story?.scene === stopOnScene) return true;
    const hero = st?.hero;
    if (!hero) break;
    const dist = Math.hypot(hero.x - targetX, hero.y - targetY);
    if (dist <= 115) return true;
    await browser.sleep(80);
  }

  const keyDeadline = Date.now() + 2600;
  while (Date.now() < keyDeadline) {
    const st = await getDebugState(browser);
    if (stopOnDialog && (st?.activeDialog || st?.openPanel)) return true;
    if (stopOnScene && st?.story?.scene === stopOnScene) return true;
    const hero = st?.hero;
    if (!hero) break;
    const dx = targetX - hero.x;
    const dy = targetY - hero.y;
    if (Math.hypot(dx, dy) <= 115) return true;
    if (Math.abs(dx) > 25) {
      await browser.holdKey(dx > 0 ? 'KeyD' : 'KeyA', 170);
    }
    if (Math.abs(dy) > 25) {
      await browser.holdKey(dy > 0 ? 'KeyS' : 'KeyW', 170);
    }
  }
  return false;
}

async function interactWithHotspot(browser, hotspotId) {
  const cur = await getDebugState(browser);
  if (cur?.activeDialog?.hotspotId === hotspotId) return;

  const hotspots = await getHotspots(browser);
  const hs = hotspots.find((h) => h.id === hotspotId);
  assert(
    hs,
    `Hotspot "${hotspotId}" not found in scene "${cur?.story?.scene}" (available: ${hotspots.map((h) => h.id).join(', ')})`,
  );

  if (hs.distance > 105) {
    await walkNearWorldPoint(browser, hs.x, hs.y, { stopOnDialog: true });
    await browser.sleep(220);
  }

  const afterWalk = await getDebugState(browser);
  if (
    afterWalk?.activeDialog?.hotspotId === hotspotId ||
    ['folio', 'bag', 'shop', 'cultivation', 'forge', 'bounty', 'debate'].includes(afterWalk?.openPanel)
  ) {
    await browser.sleep(120);
    return;
  }

  const promptSel = `[data-testid="prompt-hotspot-${hotspotId}"]`;
  const hasPrompt = await browser.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
  }, promptSel);

  if (hasPrompt) {
    try {
      await browser.clickSelector(promptSel);
    } catch {
      const stNow = await getDebugState(browser);
      if (stNow?.activeDialog?.hotspotId !== hotspotId && !stNow?.openPanel) {
        await browser.pressKey('KeyE');
      }
    }
  } else {
    await browser.pressKey('KeyE');
  }

  await browser.waitForFn(
    (hid) => {
      const s = window.__CHAPTER1_DEBUG__?.getState?.();
      return Boolean(
        s?.activeDialog?.hotspotId === hid ||
          s?.activeDialog ||
          ['folio', 'bag', 'shop', 'cultivation', 'forge', 'bounty', 'debate'].includes(s?.openPanel),
      );
    },
    { timeout: 5000, label: `interaction response for ${hotspotId}` },
    hotspotId,
  );
  await browser.sleep(150);
}

async function usePortal(browser, portalId, expectedScene) {
  const portals = await getPortals(browser);
  const p = portals.find((x) => x.id === portalId);
  assert(p, `Portal "${portalId}" not found (available: ${portals.map((x) => x.id).join(', ')})`);
  assert(p.allowed, `Portal "${portalId}" is not allowed yet (reason=${p.reason})`);

  await walkNearWorldPoint(browser, p.x, p.y, { stopOnScene: expectedScene });
  await browser.sleep(100);

  const alreadyMoved = await browser.evaluate(
    (sc) => window.__CHAPTER1_DEBUG__?.getState?.()?.story?.scene === sc,
    expectedScene,
  );
  if (!alreadyMoved) {
    const promptSel = `[data-testid="prompt-portal-${portalId}"]`;
    const hasPrompt = await browser.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }, promptSel);
    if (hasPrompt) {
      await browser.clickSelector(promptSel);
    } else {
      await browser.pressKey('KeyE');
    }
  }

  await browser.waitForFn(
    (sc) => window.__CHAPTER1_DEBUG__?.getState?.()?.story?.scene === sc,
    { timeout: 6000, label: `scene transition to ${expectedScene}` },
    expectedScene,
  );
  await browser.sleep(150);

  // Verify anti-bounce spawn rule
  await browser.sleep(240);
  const stAfter = await getDebugState(browser);
  assert(
    stAfter.story.scene === expectedScene,
    `Bounce-back detected after entering ${expectedScene} (now in ${stAfter.story.scene})`,
  );
}

async function fastTravelViaWorldMap(browser, targetScene, { snapFn = null } = {}) {
  await closeDialogIfOpen(browser);
  await browser.pressKey('KeyM');
  await browser.waitForTestId('panel-worldmap');
  await browser.sleep(100);

  if (snapFn) {
    await snapFn();
  }

  await browser.clickTestId(`worldmap-node-${targetScene}`);
  await browser.sleep(100);
  await assertStyledButton(browser, '[data-testid="worldmap-travel-btn"]', 'WorldMap travel button');
  await browser.clickTestId('worldmap-travel-btn');

  await browser.waitForFn(
    (sc) => window.__CHAPTER1_DEBUG__?.getState?.()?.story?.scene === sc,
    { timeout: 5000, label: `worldmap fast-travel to ${targetScene}` },
    targetScene,
  );
  await browser.sleep(160);
}

async function pickDialogChoice(browser, matcher, labelDesc = '') {
  const st = await getDebugState(browser);
  const choices = st?.activeDialog?.choices || [];
  const choice = choices.find((c) => {
    if (c.disabled) return false;
    if (typeof matcher === 'string') {
      return c.id === matcher || (c.label || '').includes(matcher);
    }
    if (matcher instanceof RegExp) {
      return matcher.test(c.id) || matcher.test(c.label || '') || matcher.test(c.sublabel || '');
    }
    return false;
  });
  assert(
    choice,
    `Dialog choice matching ${labelDesc || matcher} not found or disabled in "${st?.activeDialog?.hotspotId}". Available: ${JSON.stringify(
      choices.map((c) => ({ id: c.id, label: c.label, disabled: c.disabled, done: c.done })),
    )}`,
  );
  const revBefore = st?.revision ?? -1;
  const sel = `[data-testid="dialog-choice-${choice.id}"]`;
  await browser.clickSelector(sel);
  await browser.sleep(160);
  const stAfter = await getDebugState(browser);
  if ((stAfter?.revision ?? -1) === revBefore && stAfter?.activeDialog?.hotspotId === st?.activeDialog?.hotspotId) {
    // Check if an overlay intercepted the mouse click; retry once after layout settles
    const hitInfo = await browser.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return { found: false };
      const r = el.getBoundingClientRect();
      const topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        found: true,
        rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
        hitTag: topEl?.tagName,
        hitClass: topEl?.className,
        hitTestId: topEl?.getAttribute?.('data-testid') || '',
        isInside: Boolean(topEl && (el === topEl || el.contains(topEl))),
      };
    }, sel);
    console.warn(`[E2E WARN] Dialog choice "${choice.id}" click did not advance revision (${revBefore}), hitInfo=${JSON.stringify(hitInfo)}; retrying once`);
    await browser.sleep(160);
    await browser.clickSelector(sel);
    await browser.sleep(160);
  }
  return choice;
}

async function closeDialogIfOpen(browser) {
  const st = await getDebugState(browser);
  if (st?.activeDialog) {
    const hasClose = await browser.evaluate(() => Boolean(document.querySelector('[data-testid="dialog-close"]')));
    if (hasClose) {
      await browser.clickTestId('dialog-close');
    } else {
      await browser.pressKey('Escape');
    }
    await browser.sleep(100);
  }
}

async function meditateAndBreakthrough(browser, targetRealm, { snapCultivation = null } = {}) {
  await closeDialogIfOpen(browser);
  await browser.pressKey('KeyC');
  await browser.waitForTestId('panel-cultivation');
  await browser.clickTestId('cultivation-tab-practice');
  await browser.sleep(100);

  if (snapCultivation) {
    await snapCultivation();
  }

  let guard = 0;
  while (guard++ < 30) {
    const cult = (await getDebugState(browser)).cultivation;
    if (cult.realm >= targetRealm) break;
    const canBreak = await browser.evaluate(() => {
      const btn = document.querySelector('[data-testid="cultivation-breakthrough-btn"]');
      return Boolean(btn && !btn.disabled);
    });
    if (canBreak) break;
    await browser.clickTestId('cultivation-meditate-btn');
    await browser.sleep(85);
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const cultPre = (await getDebugState(browser)).cultivation;
    if (cultPre.realm >= targetRealm) break;
    await browser.clickTestId('cultivation-breakthrough-btn');
    await browser.waitForTestId('breakthrough-trial');
    await browser.waitForFn(
      () => {
        const cur = document.querySelector('[data-testid="breakthrough-cursor"]');
        if (!cur) return false;
        return parseFloat(cur.dataset.score || '0') >= 0.76;
      },
      { timeout: 4500, interval: 16, label: 'breakthrough cursor sweet spot' },
    );
    await browser.clickTestId('breakthrough-strike-btn');
    await browser.sleep(160);
    if ((await getDebugState(browser)).cultivation.realm >= targetRealm) break;
  }

  const cultAfter = (await getDebugState(browser)).cultivation;
  assert(
    cultAfter.realm >= targetRealm,
    `Breakthrough failed: expected realm >= ${targetRealm}, got ${cultAfter.realm} (xp=${cultAfter.xp})`,
  );
  await browser.clickTestId('cultivation-close');
  await browser.sleep(100);
}

async function advanceClockToSlotViaMeditation(browser, desiredSlots) {
  const wanted = Array.isArray(desiredSlots) ? desiredSlots : [desiredSlots];
  const st0 = await getDebugState(browser);
  if (wanted.includes(st0.clock?.slot)) return st0.clock;

  await closeDialogIfOpen(browser);
  await browser.pressKey('KeyC');
  await browser.waitForTestId('panel-cultivation');
  await browser.clickTestId('cultivation-tab-practice');
  await browser.sleep(80);

  for (let i = 0; i < 6; i++) {
    const st = await getDebugState(browser);
    if (wanted.includes(st.clock?.slot)) break;
    await browser.clickTestId('cultivation-meditate-btn');
    await browser.sleep(85);
  }

  await browser.clickTestId('cultivation-close');
  await browser.sleep(110);
  const stEnd = await getDebugState(browser);
  assert(wanted.includes(stEnd.clock?.slot), `Failed to reach clock slot ${wanted.join('/')}, got ${stEnd.clock?.slot}`);
  return stEnd.clock;
}

async function restoreHpFromBagIfLow(browser, minHp = 85) {
  const st0 = await getDebugState(browser);
  if (!st0?.hero || st0.hero.hp >= minHp) return;
  const usable = (st0.inventory?.items || []).find(
    (it) =>
      it.place === 'bag' &&
      it.qty > 0 &&
      (it.def === 'xuanling_dew' || it.def === 'peiyuan_pill' || it.def === 'elixir'),
  );
  if (!usable) return;

  await browser.pressKey('KeyB');
  await browser.waitForTestId('panel-bag');
  await browser.clickTestId(`bag-item-${usable.def}`);
  await browser.sleep(60);
  const hasUse = await browser.evaluate(() => Boolean(document.querySelector('[data-testid="bag-action-use"]')));
  if (hasUse) {
    await browser.clickTestId('bag-action-use');
    await browser.sleep(90);
  }
  if ((await getDebugState(browser))?.openPanel === 'bag') {
    await browser.clickTestId('bag-close');
    await browser.sleep(80);
  }
}

async function playCombatUntilResult(
  browser,
  {
    desiredResult = 'win',
    screenshotPath = null,
    preferPhase2Shot = false,
    testPauseItem = false,
    testCooldownSpam = false,
    testDash = false,
    testTalisman = false,
    testCompanion = false,
    verifyWaitFirstShot = false,
    maxDurationMs = 75000,
  } = {},
) {
  await browser.waitForFn(
    () => Boolean(window.__CHAPTER1_DEBUG__?.getState?.()?.combat?.active),
    { timeout: 6000, label: 'combat.active' },
  );

  if (verifyWaitFirstShot) {
    const s0 = await getDebugState(browser);
    assert(s0.combat.started === false, 'Spar should start with started=false waiting for player');
    const hp0 = s0.combat.player.hp;
    await browser.sleep(650);
    const s1 = await getDebugState(browser);
    assert(s1.combat.started === false, 'Master attacked before player cast first shot!');
    assert(s1.combat.player.hp === hp0, 'Player took damage before casting first shot!');
  }

  await browser.pressKey('Tab');
  await browser.sleep(70);
  const lockedState = await getDebugState(browser);
  assert(lockedState.combat?.locked === true, 'Tab did not engage combat lock-on');

  let capturedShot = false;
  let testedSpam = !testCooldownSpam;
  let testedPause = !testPauseItem;
  let testedDash = !testDash;
  let testedTalisman = !testTalisman;
  let testedCompanion = !testCompanion;
  let sawPhase2 = false;
  let sawSafeRing = false;
  let sawDebuff = false;
  let usedMultiSlot = false;
  let dodgedCount = 0;

  const SLOT_KEYS = ['Digit1', 'Digit2', 'Digit3'];
  const start = Date.now();

  while (Date.now() - start < maxDurationMs) {
    const st = await getDebugState(browser);
    const c = st?.combat;
    if (!c || !c.active || c.result) {
      break;
    }

    if (c.enemy?.phase === 2) sawPhase2 = true;
    if (c.telegraphs?.some((t) => t.kind === 'safe-ring')) sawSafeRing = true;
    if (c.enemy?.debuffs && Object.values(c.enemy.debuffs).some((v) => v > 0)) sawDebuff = true;

    if (desiredResult === 'lose') {
      if (!c.started) {
        await browser.pressKey('Digit1');
        await browser.sleep(200);
      } else {
        await browser.sleep(200);
      }
      continue;
    }

    // Companion Assist (Q, Wave 5/7) + live Battle Portrait Cut-In check!
    if (
      !testedCompanion &&
      c.started &&
      c.player.companionId &&
      (c.player.companionCooldown ?? 0) <= 0.05
    ) {
      await browser.pressKey('KeyQ');
      await browser.sleep(120);
      const afterComp = (await getDebugState(browser))?.combat;
      if (afterComp && (afterComp.player.companionCooldown ?? 0) > 0.2) {
        testedCompanion = true;
        const cutInVisible = await browser.evaluate(() => {
          const el = document.querySelector('[data-testid="companion-cutin"]');
          if (!el) return false;
          const st = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        });
        assert(cutInVisible, 'Wave 7 [data-testid="companion-cutin"] did not render on Q Companion Assist!');
        if (screenshotPath && !capturedShot && !preferPhase2Shot) {
          await browser.screenshot(screenshotPath);
          capturedShot = true;
        }
      }
    }

    // Combat Slot 4 Talisman
    if (!testedTalisman && c.started && (c.player.talismanCooldown ?? 0) <= 0.05) {
      await browser.pressKey('Digit4');
      await browser.sleep(80);
      const afterTal = (await getDebugState(browser))?.combat;
      if (afterTal && (afterTal.player.talismanCooldown > 0 || afterTal.player.talismanShield > 0)) {
        testedTalisman = true;
      }
    }

    // Shift Dash (踏影步)
    if (!testedDash && c.started && (c.player.dashCooldown ?? 0) <= 0.05) {
      await browser.keyDown('KeyD');
      await browser.pressKey('ShiftLeft');
      await browser.sleep(90);
      await browser.keyUp('KeyD');
      const afterDash = (await getDebugState(browser))?.combat;
      if (afterDash && (afterDash.player.dashCooldown > 0.1 || afterDash.player.dashActive)) {
        testedDash = true;
      }
    }

    // Rotate across all 3 equipped art slots (1 / 2 / 3)
    const slots = c.player.slots || [];
    let castIdx = -1;
    if (slots.length > 0) {
      for (let i = 0; i < slots.length; i++) {
        const sl = slots[i];
        const cost = sl?.art?.effectiveCost ?? sl?.art?.cost ?? 15;
        if (sl?.art && sl.cooldown <= 0.05 && c.player.qi >= cost) {
          castIdx = i;
          break;
        }
      }
    } else if (c.player.cooldown <= 0.05 && c.player.qi >= (c.art?.effectiveCost ?? 15)) {
      castIdx = 0;
    }

    // Respect Rival's brief counter stance: hold fire slightly if counterStance is active unless slot 4 thunder ready
    if (castIdx >= 0 && castIdx < SLOT_KEYS.length && !c.enemy?.counterStance) {
      if (castIdx > 0) usedMultiSlot = true;
      const qiBefore = c.player.qi;
      await browser.pressKey(SLOT_KEYS[castIdx]);
      await browser.sleep(60);

      if (!testedSpam && castIdx === 0) {
        const afterFirst = (await getDebugState(browser))?.combat;
        const cd0 = afterFirst?.player?.slots?.[0]?.cooldown ?? afterFirst?.player?.cooldown ?? 0;
        if (afterFirst && cd0 > 0.2) {
          const qiAfterFirst = afterFirst.player.qi;
          await browser.pressKey('Digit1');
          await browser.sleep(50);
          const afterSpam = (await getDebugState(browser))?.combat;
          assert(
            afterSpam && afterSpam.player.qi >= qiAfterFirst - 0.5,
            `Cooldown failed to block spell spam (qiBefore=${qiBefore}, afterFirst=${qiAfterFirst}, afterSpam=${afterSpam?.player?.qi})`,
          );
          testedSpam = true;
        }
      }
    }

    if (!testedPause && c.player.qi < 86) {
      const wardBefore = c.player.wardActive;
      await browser.pressKey('KeyB');
      await browser.waitForTestId('panel-bag', { timeout: 3000 });
      const pausedSt = await getDebugState(browser);
      assert(pausedSt.combat?.paused === true, 'Opening Bag during combat did not pause combat!');

      const hasElixir = await browser.evaluate(() => Boolean(document.querySelector('[data-testid="bag-item-elixir"]')));
      const itemDef = hasElixir ? 'elixir' : 'stone';
      await browser.clickTestId(`bag-item-${itemDef}`);
      await browser.sleep(70);
      const qiPreUse = (await getDebugState(browser))?.combat?.player?.qi;
      await browser.clickTestId('bag-action-use');
      await browser.sleep(110);
      const stPostUse = await getDebugState(browser);
      assert(
        stPostUse.combat.player.qi > qiPreUse,
        `Consuming ${itemDef} in combat pause did not restore Qi (${qiPreUse} -> ${stPostUse.combat.player.qi})`,
      );
      if (!wardBefore) {
        assert(stPostUse.combat.player.wardActive === false, 'Consuming item illegally refreshed 护心佩 ward!');
      }
      await browser.clickTestId('bag-close');
      await browser.sleep(90);
      testedPause = true;
    }

    // Emergency heal in tough Wave 3 fights (Rival / Boss / Master-Peak)
    if (c.player.hp < c.player.maxHp * 0.48) {
      const hasHeal = (st.inventory?.items || []).find(
        (it) =>
          it.place === 'bag' &&
          it.qty > 0 &&
          (it.def === 'xuanling_dew' || it.def === 'peiyuan_pill' || it.def === 'elixir'),
      );
      if (hasHeal) {
        await browser.pressKey('KeyB');
        await browser.waitForTestId('panel-bag', { timeout: 2500 });
        await browser.clickTestId(`bag-item-${hasHeal.def}`);
        await browser.sleep(50);
        await browser.clickTestId('bag-action-use');
        await browser.sleep(80);
        if ((await getDebugState(browser))?.openPanel === 'bag') {
          await browser.clickTestId('bag-close');
        }
      }
    }

    if (screenshotPath && !capturedShot) {
      const readyForShot = preferPhase2Shot
        ? (c.enemy?.phase === 2 && (c.telegraphs?.length > 0 || Date.now() - start > 8000)) ||
          c.enemy?.hp < c.enemy?.maxHp * 0.45
        : (c.telegraphs?.length > 0 && (c.projectiles?.length > 0 || Date.now() - start > 1800)) ||
          (c.started && Date.now() - start > 2600);
      if (readyForShot) {
        await browser.screenshot(screenshotPath);
        capturedShot = true;
      }
    }

    const sceneBounds = await browser.evaluate(
      () => window.__CHAPTER1_DEBUG__.getSceneDef()?.combatBounds || { minX: 110, maxX: 1170, minY: 350, maxY: 620 },
    );
    const midY = (sceneBounds.minY + sceneBounds.maxY) / 2;
    const midX = (sceneBounds.minX + sceneBounds.maxX) / 2;

    if (c.telegraphs?.length > 0) {
      const safeTg = c.telegraphs.find((t) => t.kind === 'safe-ring');
      const tg = safeTg || c.telegraphs[0];
      if (tg.kind === 'safe-ring') {
        const dx = tg.x - c.player.x;
        const dy = tg.y - c.player.y;
        const dist = Math.hypot(dx, dy);
        if (dist > (tg.radius || 96) * 0.65) {
          const kX = Math.abs(dx) > 16 ? (dx > 0 ? 'KeyD' : 'KeyA') : null;
          const kY = Math.abs(dy) > 16 ? (dy > 0 ? 'KeyS' : 'KeyW') : null;
          if (kX) await browser.keyDown(kX);
          if (kY) await browser.keyDown(kY);
          if ((c.player.dashCooldown ?? 1) <= 0.05 && dist > 110) {
            await browser.pressKey('ShiftLeft');
          }
          await browser.sleep(210);
          if (kY) await browser.keyUp(kY);
          if (kX) await browser.keyUp(kX);
        } else {
          await browser.sleep(100);
        }
      } else if (tg.kind === 'circle') {
        const awayX = c.player.x >= tg.x ? 'KeyD' : 'KeyA';
        const awayY = c.player.y >= tg.y ? 'KeyS' : 'KeyW';
        await browser.keyDown(awayX);
        await browser.keyDown(awayY);
        if ((c.player.dashCooldown ?? 1) <= 0.05 && (tg.progress ?? 0) >= 0.45) {
          await browser.pressKey('ShiftLeft');
        }
        await browser.sleep(200);
        await browser.keyUp(awayY);
        await browser.keyUp(awayX);
      } else {
        const vx = (tg.targetX ?? c.player.x) - tg.x;
        const vy = (tg.targetY ?? c.player.y) - tg.y;
        const perpKey =
          Math.abs(vx) >= Math.abs(vy)
            ? c.player.y > midY
              ? 'KeyW'
              : 'KeyS'
            : c.player.x > midX
              ? 'KeyA'
              : 'KeyD';
        const kiteX =
          c.enemy.x > c.player.x
            ? c.player.x > sceneBounds.minX + 120
              ? 'KeyA'
              : 'KeyD'
            : c.player.x < sceneBounds.maxX - 120
              ? 'KeyD'
              : 'KeyA';
        await browser.keyDown(perpKey);
        await browser.keyDown(kiteX);
        if ((c.player.dashCooldown ?? 1) <= 0.05 && (tg.progress ?? 0) >= 0.45) {
          await browser.pressKey('ShiftLeft');
        }
        await browser.sleep(200);
        await browser.keyUp(kiteX);
        await browser.keyUp(perpKey);
      }
      dodgedCount++;
    } else {
      const dist = Math.hypot(c.enemy.x - c.player.x, c.enemy.y - c.player.y);
      if (dist < 270) {
        const awayX =
          c.enemy.x > c.player.x
            ? c.player.x > sceneBounds.minX + 140
              ? 'KeyA'
              : 'KeyD'
            : c.player.x < sceneBounds.maxX - 140
              ? 'KeyD'
              : 'KeyA';
        await browser.holdKey(awayX, 140);
      } else {
        const moveKey =
          c.player.y > midY + 35
            ? 'KeyW'
            : c.player.y < midY - 35
              ? 'KeyS'
              : c.player.x > midX
                ? 'KeyA'
                : 'KeyD';
        await browser.holdKey(moveKey, 90);
      }
    }
  }

  const finalSt = await getDebugState(browser);
  return {
    finalState: finalSt,
    capturedShot,
    dodgedCount,
    testedSpam,
    testedPause,
    testedDash,
    testedTalisman,
    testedCompanion,
    sawPhase2,
    sawSafeRing,
    sawDebuff,
    usedMultiSlot,
  };
}

async function runWave3Campaign(url, { screenshotsDir, modeLabel, fullCampaign = true }) {
  const browser = await launchBrowser({ width: 1280, height: 720, disableWebGL: false });
  const audits = [];
  const screenshots = [];

  async function snap(filename, auditOpts = null) {
    if (screenshotsDir) {
      const out = path.join(screenshotsDir, filename);
      await browser.screenshot(out);
      screenshots.push(out);
    }
    if (auditOpts) {
      const res = await auditPageUiRules(browser, `${modeLabel}:${filename}`, auditOpts);
      audits.push(res);
    }
  }

  try {
    await browser.goto(url);
    await waitForBoot(browser);

    if (modeLabel === 'offline') {
      const isOffline = await browser.evaluate(() => window.__OFFLINE_MODE__ === true);
      assert(isOffline, 'window.__OFFLINE_MODE__ must be true in offline single-file HTML');
    }

    // ===== FLOW 1: Main Menu & Character Creation =====
    await browser.waitForTestId('screen-menu');
    await browser.waitForTestId('menu-crest');
    await browser.waitForTestId('menu-new-game');
    await snap('01-main-menu.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });

    await openCityCreation(browser);
    await assertStyledButton(browser, '[data-testid="creation-gender-male"]', 'Creation gender pill');
    await assertStyledButton(browser, '[data-testid="creation-confirm"]', 'Creation confirm button');
    await snap('02-creation-default.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    await browser.clickTestId('creation-aptitude-toggle');
    await browser.waitForTestId('creation-aptitude-popover');
    const aptBefore = await browser.evaluate(() => {
      const st = window.__CHAPTER1_DEBUG__.getState();
      return { seed: st.draft.aptitude.seed, roots: [...st.draft.aptitude.roots] };
    });
    await snap('03-creation-aptitude.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    await browser.clickTestId('creation-aptitude-toggle');
    await browser.sleep(70);
    await browser.clickTestId('creation-gender-female');
    await browser.setInputValue('creation-name-input', '林清歌');
    await browser.clickTestId('creation-gender-male');
    await browser.clickTestId('creation-gender-female');
    await browser.clickTestId('creation-aptitude-toggle');
    await browser.waitForTestId('creation-aptitude-popover');
    const aptAfter = await browser.evaluate(() => {
      const st = window.__CHAPTER1_DEBUG__.getState();
      return { seed: st.draft.aptitude.seed, roots: [...st.draft.aptitude.roots], name: st.draft.name, gender: st.draft.gender };
    });
    assert(aptAfter.seed === aptBefore.seed, `Aptitude seed rerolled! ${aptBefore.seed} -> ${aptAfter.seed}`);
    assert(JSON.stringify(aptAfter.roots) === JSON.stringify(aptBefore.roots), 'Aptitude roots changed!');
    assert(aptAfter.name === '林清歌' && aptAfter.gender === 'female', 'Draft name/gender mismatch');

    await browser.clickTestId('creation-aptitude-toggle');
    await browser.sleep(70);
    await browser.clickTestId('creation-confirm');
    await browser.waitForTestId('hud-root');

    const startSt = await getDebugState(browser);
    assert(startSt.screen === 'play' && startSt.story.scene === 'courtyard', 'Failed to enter Courtyard');
    assert(startSt.clock?.day === 1 && startSt.clock?.slot === 'morning', 'Clock did not start at Day 1 morning');
    assert(startSt.cultivation?.realm === 1, 'Cultivation did not start at Realm 1');

    const hasSaveV2 = await browser.evaluate(() => Boolean(localStorage.getItem('chapter1.demo.v2')));
    assert(hasSaveV2, 'Auto-save not persisted to localStorage chapter1.demo.v2 after 入庭');

    // Courtyard now displays daylight courtyard-day.webp (初一·晨) + HD-2D pixel alchemy_stove & meditation_mat!
    await snap('04-courtyard-day-v4.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });
    await assertStyledButton(browser, '[data-testid="hud-tracker"]', 'HUD quest tracker');
    assert(!(await browser.evaluate(() => document.querySelector('[data-testid="prompt-hotspot-master"] .ui-kbd')?.getClientRects().length)),
      'Teacher interaction key should be hidden across the courtyard');
    await assertStyledButton(browser, '[data-testid="hud-btn-bag"]', 'HUD bag button');
    await assertStyledButton(browser, '[data-testid="hud-btn-map"]', 'HUD map button');
    await assertStyledButton(browser, '[data-testid="hud-btn-cultivation"]', 'HUD cultivation button');

    // ===== STAGE 1: Courtyard Bag/Chest, 8-Art Folio, Spar 1->2 & Shift Dash =====
    const pos0 = { x: startSt.hero.x, y: startSt.hero.y };
    await browser.holdKey('KeyD', 240);
    await browser.holdKey('KeyS', 160);
    const pos1 = (await getDebugState(browser)).hero;
    assert(Math.hypot(pos1.x - pos0.x, pos1.y - pos0.y) > 12, 'Keyboard movement did not move hero');

    await browser.pressKey('KeyB');
    await browser.waitForTestId('panel-bag');
    await browser.clickTestId('bag-item-charm');
    await browser.clickTestId('bag-action-equip');
    await browser.sleep(80);
    await browser.clickTestId('bag-tab-case');
    await browser.sleep(80);
    await browser.clickTestId('bag-item-snowrobe');
    await browser.clickTestId('bag-action-transfer');
    await browser.sleep(70);
    await browser.clickTestId('bag-item-snow');
    await browser.clickTestId('bag-action-transfer');
    await browser.sleep(70);
    await browser.clickTestId('bag-tab-bag');
    await browser.sleep(70);
    await browser.clickTestId('bag-item-snowrobe');
    await browser.clickTestId('bag-action-equip');
    await browser.sleep(70);
    await browser.clickTestId('bag-item-snow');
    await assertStyledButton(browser, '[data-testid="bag-action-equip"]', 'Bag equip button');
    await browser.clickTestId('bag-action-equip');
    await browser.sleep(90);

    const stBag = await getDebugState(browser);
    assert(stBag.loadout.robe === 'snowrobe' && stBag.loadout.maxHp === 100, 'Equipping 素雪道袍 failed');
    assert(stBag.loadout.heart === 'snow' && stBag.loadout.discount === 4, 'Equipping 听雪佩 failed');
    await snap('05-act1-bag-equip.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });
    await browser.clickTestId('bag-close');
    await browser.sleep(90);

    const teacher = (await getHotspots(browser)).find((h) => h.id === 'master');
    await walkNearWorldPoint(browser, teacher.x - 90, teacher.y + 40);
    await browser.waitForFn(() => document.querySelector('[data-testid="prompt-hotspot-master"] .ui-kbd')?.getClientRects().length > 0,
      { label: 'Teacher interaction key appears only within reach' });
    await assertStyledButton(browser, '[data-testid="prompt-hotspot-master"]', 'Nearby courtyard world prompt');
    await interactWithHotspot(browser, 'master');
    if ((await getDebugState(browser)).openPanel !== 'folio') {
      await pickDialogChoice(browser, /folio|pick|art|择术|请教|选术|八门/i, 'open 8-art folio');
    }
    await browser.waitForTestId('panel-folio');
    await assertStyledButton(browser, '[data-testid="folio-art-sword"]', '8-art folio tile');
    await assertStyledButton(browser, '[data-testid="folio-confirm"]', 'Folio confirm button');
    await browser.clickTestId('folio-art-sword');
    await browser.sleep(60);
    await browser.clickTestId('folio-art-fire');
    await browser.sleep(60);
    await snap('06-act1-folio-8arts.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });
    await browser.clickTestId('folio-close');
    await browser.sleep(80);
    assert((await getDebugState(browser)).story.lesson.chosenArtId === null, 'Previewing arts illegally set chosenArtId!');

    await interactWithHotspot(browser, 'master');
    if ((await getDebugState(browser)).openPanel !== 'folio') {
      await pickDialogChoice(browser, /folio|pick|art|择术|请教|选术|八门/i, 'open folio confirm');
    }
    await browser.waitForTestId('panel-folio');
    await browser.clickTestId('folio-art-wood');
    await browser.sleep(60);
    await browser.clickTestId('folio-confirm');
    await browser.sleep(120);
    await closeDialogIfOpen(browser);

    await browser.pressKey('KeyJ');
    await browser.waitForTestId('panel-journal');
    await browser.clickTestId('journal-jump-bag');
    await browser.waitForTestId('panel-bag');
    await browser.clickTestId('bag-item-text.wood');
    await browser.clickTestId('bag-action-learn');
    await browser.sleep(100);
    if ((await getDebugState(browser))?.openPanel === 'bag') {
      await browser.clickTestId('bag-close');
      await browser.sleep(80);
    }

    if (!(await getDebugState(browser))?.combat?.active) {
      await interactWithHotspot(browser, 'master');
      await pickDialogChoice(browser, /spar|fight|试手|切磋|演练|开课/i, 'start spar');
    }
    await playCombatUntilResult(browser, { desiredResult: 'lose', verifyWaitFirstShot: true });
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.lesson.firstResult === 'lose', 'Expected firstResult=lose');

    await interactWithHotspot(browser, 'master');
    const hasBarter = (await getDebugState(browser)).activeDialog?.choices?.some(
      (c) => !c.disabled && /barter|elixir|换丹|回气丹/i.test(`${c.id} ${c.label}`),
    );
    if (hasBarter) {
      await pickDialogChoice(browser, /barter|elixir|换丹|回气丹/i, 'barter elixir');
      await closeDialogIfOpen(browser);
      await interactWithHotspot(browser, 'master');
    }

    await pickDialogChoice(browser, /spar|rematch|再战|再试|切磋/i, 'rematch spar');
    const winSpar = await playCombatUntilResult(browser, {
      desiredResult: 'win',
      screenshotPath: screenshotsDir ? path.join(screenshotsDir, '07-act1-spar-combat.png') : null,
      testCooldownSpam: true,
      testPauseItem: true,
      testDash: true,
    });
    assert(winSpar.testedSpam, 'Cooldown spam guard not exercised');
    assert(winSpar.testedPause, 'Pause-bag elixir consumption not exercised');
    assert(winSpar.testedDash, 'Shift Dash (踏影步) not triggered!');
    if (winSpar.capturedShot && screenshotsDir) screenshots.push(path.join(screenshotsDir, '07-act1-spar-combat.png'));
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.lesson.won === true, 'Rematch spar did not set won=true');

    await interactWithHotspot(browser, 'master');
    await pickDialogChoice(browser, 'farewell', 'farewell master');
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.lesson.farewellDone === true, 'Farewell did not complete');

    // Save EARLY manual checkpoint for strict rollback!
    await browser.pressKey('Escape');
    await browser.waitForTestId('panel-pause');
    await browser.clickTestId('pause-load');
    await browser.waitForTestId('panel-saves');
    await browser.evaluate(() => {
      const btn = [...document.querySelectorAll('[data-testid="panel-saves"] button')].find(
        (b) => (b.textContent || '').trim() === '另存新档',
      );
      if (!btn) throw new Error('另存新档 button not found');
      btn.click();
    });
    await browser.sleep(150);
    const earlySlotId = (await getDebugState(browser)).activeSlotId;
    assert(earlySlotId && earlySlotId.startsWith('slot-'), `Expected manual slot-* ID, got ${earlySlotId}`);
    await browser.pressKey('Escape');
    await browser.sleep(100);

    // ===== STAGE 2: Family Hall, South Street + Bounty Board, Tea House + Dao Debate, Craft Lane + Forge Tempering =====
    await usePortal(browser, 'to-family-hall', 'family-hall');
    await snap('08-family-hall.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    await interactWithHotspot(browser, 'steward');
    await pickDialogChoice(browser, 'greet-steward', 'greet steward');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'family-ledger');
    await pickDialogChoice(browser, 'ledger-balanced', 'balance ledger');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'ancestral-box');
    await pickDialogChoice(browser, 'keepsake-leave', 'leave keepsake');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'steward');
    await browser.waitForFn(
      () => {
        const img = document.querySelector('[data-testid="dialog-portrait"] img.ui-dialog__portrait-painted');
        return Boolean(img && img.complete && img.naturalWidth >= 256);
      },
      { timeout: 3000, label: 'painted steward.webp portrait in family-hall' },
    );
    await pickDialogChoice(browser, 'departure-dinner', 'departure dinner');
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.sideQuests.familyFarewell.dinnerDone === true, '家宅临别 did not complete');

    await usePortal(browser, 'to-courtyard', 'courtyard');
    await usePortal(browser, 'to-south-street', 'south-street');
    await snap('09a-south-street-clean-v8.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    // Test Wave 4 dialog keyboard shortcuts: Digit2 (read-notice) and Digit1 (open-bounty)!
    await interactWithHotspot(browser, 'noticeboard');
    const revBeforeNoticeKey = (await getDebugState(browser)).revision;
    await browser.pressKey('Digit2');
    await browser.sleep(160);
    assert(
      (await getDebugState(browser)).revision > revBeforeNoticeKey,
      'Wave 4 dialog keyboard shortcut Digit2 did not dispatch read-notice!',
    );
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'noticeboard');
    await browser.pressKey('Digit1');
    await browser.waitForTestId('panel-bounty', { timeout: 4000 });
    await assertStyledButton(browser, '[data-testid="bounty-action-bounty-wolf"]', 'Bounty accept button');
    await snap('10-panel-bounty.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });
    await browser.clickTestId('bounty-action-bounty-wolf');
    await browser.sleep(60);
    await browser.clickTestId('bounty-action-bounty-rogue');
    await browser.sleep(60);
    await browser.clickTestId('bounty-action-bounty-shrine');
    await browser.sleep(80);
    await browser.clickTestId('bounty-close');
    await browser.sleep(80);

    await interactWithHotspot(browser, 'noodle');
    await assertStyledButton(browser, '[data-testid^="dialog-choice-"]', 'Dialog choice card');
    await assertStyledButton(browser, '[data-testid="dialog-close"]', 'Dialog close button');
    await browser.waitForTestId('dialog-portrait', { timeout: 2500 });
    await snap('09-south-street.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });
    await pickDialogChoice(browser, 'accept-noodle-debt', 'accept noodle debt');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'noodle');
    await pickDialogChoice(browser, 'token', 'noodle token');
    await closeDialogIfOpen(browser);

    // Regression guard #15-2: stale waypoints/pendingTarget must clear when panel opens mid-walk
    {
      const streetHotspots = await getHotspots(browser);
      const farPier = streetHotspots.find((h) => h.id === 'pier-outpost');
      assert(farPier && farPier.distance > 140, 'Expected hero far from pier-outpost after noodle');
      await browser.clickPoint(farPier.clientX, farPier.clientY, 'left');
      await browser.sleep(90);
      await browser.pressKey('KeyB');
      await browser.waitForTestId('panel-bag');
      await browser.sleep(90);
      await browser.clickTestId('bag-close');
      await browser.sleep(110);
      const posAfterClose = (await getDebugState(browser)).hero;
      await browser.sleep(600);
      const stAfterWait = await getDebugState(browser);
      const drift = Math.hypot(stAfterWait.hero.x - posAfterClose.x, stAfterWait.hero.y - posAfterClose.y);
      assert(stAfterWait.activeDialog === null, `[Regression #15-2] Phantom dialog opened: ${stAfterWait.activeDialog?.hotspotId}`);
      assert(drift < 6, `[Regression #15-2] Hero walked ${drift.toFixed(1)}px from stale waypoints!`);
    }

    await interactWithHotspot(browser, 'herb');
    await pickDialogChoice(browser, 'accept-herb-trail', 'accept herb trail');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'herb');
    await pickDialogChoice(browser, 'token', 'herb token');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'pier-outpost');
    await pickDialogChoice(browser, 'ask-mist-delay', 'ask mist delay');
    await closeDialogIfOpen(browser);

    // ===== WAVE 3 NEW SCENE #11: Tea House (临水茶楼) + 3-Round Dao Debate =====
    await usePortal(browser, 'to-tea-house', 'tea-house');
    await snap('11-tea-house.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    await interactWithHotspot(browser, 'storyteller');
    await browser.waitForFn(
      () => {
        const img = document.querySelector('[data-testid="dialog-portrait"] img.ui-dialog__portrait-painted');
        return Boolean(img && img.complete && img.naturalWidth >= 256);
      },
      { timeout: 3000, label: 'painted storyteller.webp portrait in tea-house' },
    );
    await pickDialogChoice(browser, 'listen-tale', 'listen storyteller tale');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'rival-guest');
    await pickDialogChoice(browser, 'meet-rival-toast', 'toast rival in tea house');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'tea-table');
    await pickDialogChoice(browser, 'search-tea-frag', 'collect scroll frag #1 at tea table');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'tea-table');
    await pickDialogChoice(browser, 'tea-drink', 'drink tea');
    await closeDialogIfOpen(browser);

    // Interactive 3-Round Dao Debate via Wave 4 keyboard shortcuts (1=attack, 3=flow, 2=defend)!
    await interactWithHotspot(browser, 'storyteller');
    await pickDialogChoice(browser, 'start-debate', 'start dao debate');
    await browser.waitForTestId('panel-debate');
    await browser.waitForTestId('debate-cue');
    await assertStyledButton(browser, '[data-testid="debate-move-attack"]', 'Debate attack move button');
    await snap('12-panel-debate.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });
    await browser.pressKey('Digit1');
    await browser.sleep(110);
    await browser.pressKey('Digit3');
    await browser.sleep(110);
    await browser.pressKey('Digit2');
    await browser.sleep(140);
    assert((await getDebugState(browser)).story.teaHouse.debateWon === true, '3-round Dao Debate (keys 1/3/2) did not win!');
    assert(
      (await getDebugState(browser)).inventory.items.some((i) => i.def === 'tea_letter'),
      '茶楼密信 (tea_letter) not awarded after winning Dao Debate!',
    );
    await browser.clickTestId('debate-close');
    await browser.sleep(90);

    // ===== WAVE 4 NEW SCENE #13: Academy Hall (传法书院) — Side Quest 9 Starter Heart-Method =====
    await usePortal(browser, 'to-academy-hall', 'academy-hall');
    await snap('13-academy-hall.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });
    await interactWithHotspot(browser, 'librarian');
    await pickDialogChoice(browser, 'accept-scroll-quest', 'accept academy scroll quest');
    await closeDialogIfOpen(browser);
    assert(
      (await getDebugState(browser)).cultivation.unlockedHeartMethods?.includes('heart-calm'),
      'librarian did not unlock starter heart-calm Heart-Method!',
    );
    await interactWithHotspot(browser, 'bronze-dummy');
    await pickDialogChoice(browser, 'dummy-drill', 'academy bronze dummy drill');
    await closeDialogIfOpen(browser);

    // Return to Tea House -> direct portal to Craft Lane!
    await usePortal(browser, 'to-tea-house', 'tea-house');
    await usePortal(browser, 'to-craft-lane', 'craft-lane');
    await snap('14-craft-lane-forge.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    // Buy 2x flame_sand (1 for thunder_talisman craft, 1 for Forge Tempering!) + talisman_paper
    await interactWithHotspot(browser, 'alchemist');
    await pickDialogChoice(browser, 'ask-fire-tip', 'ask fire tip');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'alchemist');
    await pickDialogChoice(browser, 'open-alchemist-shop', 'open alchemist shop');
    await browser.waitForTestId('panel-shop');
    await browser.clickTestId('shop-item-alc-flame-sand');
    await browser.sleep(60);
    await browser.clickTestId('shop-buy-btn');
    await browser.sleep(80);
    await browser.clickTestId('shop-buy-btn');
    await browser.sleep(80);
    await browser.clickTestId('shop-close');
    await browser.sleep(80);

    await interactWithHotspot(browser, 'talisman-master');
    await pickDialogChoice(browser, 'ask-talisman-tip', 'ask talisman tip');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'talisman-master');
    await pickDialogChoice(browser, 'open-talisman-shop', 'open talisman shop');
    await browser.waitForTestId('panel-shop');
    await browser.clickTestId('shop-item-tal-paper');
    await browser.sleep(60);
    await browser.clickTestId('shop-buy-btn');
    await browser.sleep(80);
    await browser.clickTestId('shop-close');
    await browser.sleep(80);

    // Blacksmith Forge Tempering (TEMPER_GEAR -> 淬灵+1 on worn 听雪佩)!
    await interactWithHotspot(browser, 'forge-stall');
    await pickDialogChoice(browser, 'forge-refine', 'forge refine talk');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'forge-stall');
    await pickDialogChoice(browser, 'open-forge', 'open forge tempering panel');
    await browser.waitForTestId('panel-forge');
    const snowUid = (await getDebugState(browser)).inventory.items.find((i) => i.def === 'snow')?.uid;
    assert(snowUid, 'Worn snow pendant UID not found for tempering');
    await browser.clickTestId(`forge-item-${snowUid}`);
    await browser.sleep(70);
    await assertStyledButton(browser, '[data-testid="forge-temper-btn"]', 'Forge temper button');
    await browser.waitForTestId('forge-stat-diff', { timeout: 2500 });
    const forgeDiffText = await browser.evaluate(
      () => document.querySelector('[data-testid="forge-stat-diff"]')?.innerText || '',
    );
    assert(forgeDiffText.includes('→'), `Expected explicit Before → After diff in forge-stat-diff, got: ${forgeDiffText}`);
    await snap('14-panel-forge.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });
    await browser.clickTestId('forge-temper-btn');
    await browser.sleep(110);
    const snowAfterTemper = (await getDebugState(browser)).inventory.items.find((i) => i.uid === snowUid);
    assert(snowAfterTemper?.temperLevel === 1, `Expected snow temperLevel=1, got ${snowAfterTemper?.temperLevel}`);
    await browser.clickTestId('forge-close');
    await browser.sleep(80);

    // Cultivation & Interactive Fire-Bar Crafting (C) + Equip starter Passive Heart-Method (heart-calm)
    await browser.pressKey('KeyC');
    await browser.waitForTestId('panel-cultivation');
    await browser.clickTestId('cultivation-tab-practice');
    await browser.sleep(80);
    await browser.clickTestId('cultivation-heart-heart-calm');
    await browser.sleep(80);
    assert(
      (await getDebugState(browser)).cultivation.equippedHeartMethod === 'heart-calm',
      'Equipping heart-calm passive Heart-Method failed!',
    );
    const xpBeforeMed = (await getDebugState(browser)).cultivation.xp;
    await browser.clickTestId('cultivation-meditate-btn');
    await browser.sleep(90);
    assert((await getDebugState(browser)).cultivation.xp > xpBeforeMed, 'Meditation did not increase XP!');

    await browser.clickTestId('cultivation-tab-craft');
    await browser.sleep(80);
    await browser.clickTestId('craft-recipe-craft-thunder');
    await browser.sleep(70);
    await browser.clickTestId('craft-start-btn');
    await browser.waitForFn(
      () => {
        const cur = document.querySelector('[data-testid="craft-fire-bar"] .ui-gauge__cursor');
        return Boolean(cur && parseFloat(cur.dataset.heatScore || '0') >= 0.72);
      },
      { timeout: 4000, interval: 18, label: 'craft fire sweet spot' },
    );
    await browser.clickTestId('craft-strike-btn');
    await browser.sleep(110);
    assert(
      (await getDebugState(browser)).inventory.items.some((i) => i.def === 'thunder_talisman' && i.qty >= 1),
      'Crafting thunder_talisman failed!',
    );
    await browser.clickTestId('cultivation-close');
    await browser.sleep(80);

    // 16-Scene World Map (M) — Contract v5 hard check: 16 nodes, high-contrast worldmap-legend, AND <35% screen coverage!
    await fastTravelViaWorldMap(browser, 'south-street', {
      snapFn: async () => {
        const nodeCount = await browser.evaluate(
          () => document.querySelectorAll('[data-testid^="worldmap-node-"]').length,
        );
        assert(nodeCount === 16, `Expected 16 worldmap nodes in Wave 5, found ${nodeCount}`);
        await browser.waitForTestId('worldmap-legend', { timeout: 2500 });
        await snap('15-panel-worldmap-v5.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });
      },
    });

    // ===== STAGE 3: Herb Slope (Wolf), Bamboo Woods (2nd Art + Rogue), Realm 2, Cliff Pavilion (Rival Duel!) =====
    await usePortal(browser, 'to-herb-slope', 'herb-slope');
    await interactWithHotspot(browser, 'wolf');
    await pickDialogChoice(browser, 'fight', 'fight wolf');
    await playCombatUntilResult(browser, { desiredResult: 'win', testDash: true, maxDurationMs: 55000 });
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.slope.status === 'resolved', 'Wolf fight did not resolve slope');

    await interactWithHotspot(browser, 'spirit-herb');
    await pickDialogChoice(browser, 'harvest', 'harvest spirit herb');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'spirit-spring');
    await pickDialogChoice(browser, 'spring-meditate', 'spring meditate');
    await closeDialogIfOpen(browser);

    // Offline abbreviated mode finishes after verifying all core Wave 3 systems + strict rollback
    if (!fullCampaign) {
      await meditateAndBreakthrough(browser, 2);
      await browser.pressKey('Escape');
      await browser.waitForTestId('panel-pause');
      await browser.clickTestId('pause-load');
      await browser.waitForTestId('panel-saves');
      await browser.clickSelector(`[data-testid="save-slot-${earlySlotId}"] button.ui-btn--primary`);
      await browser.waitForTestId('hud-root');
      const rb = await getDebugState(browser);
      assert(
        rb.story.scene === 'courtyard' &&
          rb.cultivation.realm === 1 &&
          rb.cultivation.equippedHeartMethod === null &&
          rb.cultivation.activeCompanion === null &&
          rb.story.slope.status === 'threat' &&
          !rb.story.teaHouse?.debateWon,
        'Offline strict rollback failed!',
      );
      const errs = browser.getErrors();
      return {
        ok: errs.consoleErrors.length === 0 && errs.pageErrors.length === 0 && errs.networkFailures.length === 0 && audits.every((a) => a.ok),
        modeLabel,
        errors: errs,
        audits,
        screenshots,
      };
    }

    await usePortal(browser, 'to-bamboo-woods', 'bamboo-woods');
    await snap('16-bamboo-woods.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    await interactWithHotspot(browser, 'bamboo-dew-node');
    await pickDialogChoice(browser, 'harvest-dew', 'harvest bamboo dew');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'wood-scout');
    await pickDialogChoice(browser, 'ask-woods', 'ask wood scout');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'wood-scout');
    await pickDialogChoice(browser, 'scout-drill', 'wood scout drill');
    await closeDialogIfOpen(browser);

    await interactWithHotspot(browser, 'sword-stele');
    await pickDialogChoice(browser, 'search-stele-frag', 'collect scroll frag #2 at sword stele');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'sword-stele');
    await pickDialogChoice(browser, 'observe-stele', 'observe sword stele');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'sword-stele');
    await pickDialogChoice(browser, /^comprehend-/, 'comprehend 2nd art');
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).cultivation.learnedArts.length >= 2, '2nd Art not learned');

    await restoreHpFromBagIfLow(browser, 75);
    await interactWithHotspot(browser, 'rogue');
    await pickDialogChoice(browser, 'fight-rogue', 'fight rogue');
    await playCombatUntilResult(browser, { desiredResult: 'win', maxDurationMs: 55000 });
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.bamboo.rogueStatus === 'cleared', 'Rogue not cleared');
    await interactWithHotspot(browser, 'wood-scout');
    await pickDialogChoice(browser, 'claim-stash', 'claim scout stash');
    await closeDialogIfOpen(browser);

    // Breakthrough to Realm 2!
    await meditateAndBreakthrough(browser, 2);

    // ===== WAVE 3 NEW SCENE #12: Cliff Pavilion (望江古亭) + Ancient Chest + Rival Duel (陆沉舟)! =====
    await usePortal(browser, 'to-cliff-pavilion', 'cliff-pavilion');
    await snap('17-cliff-pavilion.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    await interactWithHotspot(browser, 'cliff-view');
    await pickDialogChoice(browser, 'cliff-meditate', 'cliff view meditate');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'cliff-chest');
    await pickDialogChoice(browser, 'open-chest-letter', 'open cliff chest with tea letter');
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.cliffPavilion.chestOpened === true, 'Cliff chest not opened!');

    await restoreHpFromBagIfLow(browser, 100);
    await interactWithHotspot(browser, 'rival-duel');
    await pickDialogChoice(browser, 'fight-rival', 'duel rival 陆沉舟');
    const rivalWin = await playCombatUntilResult(browser, {
      desiredResult: 'win',
      screenshotPath: screenshotsDir ? path.join(screenshotsDir, '18-rival-duel-combat.png') : null,
      testDash: true,
      maxDurationMs: 90000,
    });
    if (rivalWin.capturedShot && screenshotsDir) screenshots.push(path.join(screenshotsDir, '18-rival-duel-combat.png'));
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.cliffPavilion.duelWon === true, 'Rival duel not marked won!');

    // Verify Journal 3rd Tab: 人物 (NPC Codex) + Wave 5 Companion Invite (陆沉舟 rival)!
    await browser.pressKey('KeyJ');
    await browser.waitForTestId('panel-journal');
    await browser.clickTestId('journal-tab-codex');
    await browser.sleep(90);
    const codexCount = await browser.evaluate(
      () => document.querySelectorAll('[data-testid^="journal-codex-"]').length,
    );
    assert(codexCount >= 6, `Expected >= 6 met NPCs in Journal Codex, found ${codexCount}`);
    await browser.clickTestId('journal-codex-rivalNpc');
    await browser.sleep(80);
    await browser.waitForTestId('journal-companion-btn', { timeout: 2500 });
    if ((await getDebugState(browser)).cultivation.activeCompanion !== 'rival') {
      await browser.clickTestId('journal-companion-btn');
      await browser.sleep(90);
    }
    assert(
      (await getDebugState(browser)).cultivation.activeCompanion === 'rival',
      'Inviting rival (陆沉舟) as active Companion failed!',
    );
    await browser.waitForFn(
      () => {
        const img = document.querySelector('[data-testid="panel-journal"] img.ui-dialog__portrait-painted');
        return Boolean(img && img.complete && img.naturalWidth >= 256);
      },
      { timeout: 3000, label: 'painted rival.webp portrait in Journal Codex' },
    );
    await snap('19-panel-codex.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });
    await browser.clickTestId('journal-close');
    await browser.sleep(80);

    // Complete 面摊旧账 + Craft Lane Night Market (坊市夜谈) + Courtyard Master Advanced Trial (3rd Art!)
    await fastTravelViaWorldMap(browser, 'south-street');
    await interactWithHotspot(browser, 'noodle');
    await pickDialogChoice(browser, 'return-noodle-ledger', 'return noodle ledger');
    await closeDialogIfOpen(browser);

    await usePortal(browser, 'to-craft-lane', 'craft-lane');
    await advanceClockToSlotViaMeditation(browser, 'night');
    const nightHotspots = await getHotspots(browser);
    assert(nightHotspots.some((h) => h.id === 'night-merchant'), 'night-merchant not visible at night!');
    assert(!nightHotspots.some((h) => h.id === 'alchemist'), 'alchemist should hide at night!');

    await interactWithHotspot(browser, 'night-merchant');
    await pickDialogChoice(browser, 'appraise-sense', 'appraise night merchant');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'night-merchant');
    await pickDialogChoice(browser, 'claim-lotus-seal', 'claim lotus seal');
    await closeDialogIfOpen(browser);

    await browser.pressKey('KeyB');
    await browser.waitForTestId('panel-bag');
    await browser.clickTestId('bag-item-lotus_seal');
    await browser.sleep(60);
    await browser.clickTestId('bag-action-equip');
    await browser.sleep(80);
    await browser.clickTestId('bag-close');
    await browser.sleep(80);

    await fastTravelViaWorldMap(browser, 'courtyard');
    await snap('17b-courtyard-night-v8.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });
    await restoreHpFromBagIfLow(browser, 95);
    await interactWithHotspot(browser, 'master');
    await pickDialogChoice(browser, 'start-adv-trial', 'master advanced trial');
    await playCombatUntilResult(browser, { desiredResult: 'win', maxDurationMs: 70000 });
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);

    const unreadBook = (await getDebugState(browser)).inventory.items.find(
      (i) => i.place === 'bag' && i.def.startsWith('text.') && !i.read,
    );
    if (unreadBook) {
      await browser.pressKey('KeyB');
      await browser.waitForTestId('panel-bag');
      await browser.clickTestId(`bag-item-${unreadBook.def}`);
      await browser.sleep(60);
      await browser.clickTestId('bag-action-learn');
      await browser.sleep(100);
      if ((await getDebugState(browser))?.openPanel === 'bag') {
        await browser.clickTestId('bag-close');
        await browser.sleep(80);
      }
    }
    assert((await getDebugState(browser)).cultivation.learnedArts.length >= 3, '3rd Art not learned');

    // ===== STAGE 4: Old Shrine (via Cliff Pavilion portal!) + 3-Lantern Puzzle + Stone Golem =====
    await fastTravelViaWorldMap(browser, 'cliff-pavilion');
    await usePortal(browser, 'to-old-shrine', 'old-shrine');

    await interactWithHotspot(browser, 'shrine-guard');
    await pickDialogChoice(browser, 'ask-array', 'ask shrine array');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'ancient-stele');
    await pickDialogChoice(browser, 'search-shrine-frag', 'collect scroll frag #3 at ancient stele');
    await closeDialogIfOpen(browser);
    for (const lid of ['lantern-left', 'lantern-mid', 'lantern-right']) {
      await interactWithHotspot(browser, lid);
      await pickDialogChoice(browser, 'toggle-lantern', `toggle ${lid}`);
      await closeDialogIfOpen(browser);
    }
    assert((await getDebugState(browser)).story.shrine.solved === true, 'Shrine 3-lantern puzzle not solved!');

    await restoreHpFromBagIfLow(browser, 95);
    await interactWithHotspot(browser, 'golem');
    await pickDialogChoice(browser, 'fight-golem', 'fight stone golem');
    await playCombatUntilResult(browser, { desiredResult: 'win', maxDurationMs: 75000 });
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.shrine.golemStatus === 'cleared', 'Stone Golem not cleared!');
    await interactWithHotspot(browser, 'shrine-guard');
    await pickDialogChoice(browser, 'claim-water-charm', 'claim water charm');
    await browser.sleep(150);
    await closeDialogIfOpen(browser);
    const stAfterCharm = await getDebugState(browser);
    assert(
      stAfterCharm.inventory.items.some((i) => i.def === 'water_charm' && i.place === 'bag'),
      `water_charm missing from bag after claim-water-charm! shrine=${JSON.stringify(stAfterCharm.story.shrine)} notice=${JSON.stringify(stAfterCharm.notice)} items=${JSON.stringify(stAfterCharm.inventory.items.map((x) => `${x.def}:${x.place}`))}`,
    );

    // ===== WAVE 4 ACADEMY: Submit 3 Scroll Frags -> Unlock All 3 Heart-Methods -> 3-Wave Survival Gauntlet! =====
    await fastTravelViaWorldMap(browser, 'academy-hall');
    await interactWithHotspot(browser, 'librarian');
    await pickDialogChoice(browser, 'submit-scroll-frags', 'submit 3 scroll frags');
    await closeDialogIfOpen(browser);
    const cultAllH = (await getDebugState(browser)).cultivation;
    assert(
      cultAllH.unlockedHeartMethods?.includes('heart-blade') &&
        cultAllH.unlockedHeartMethods?.includes('heart-bastion'),
      `All 3 Heart-Methods not unlocked: ${JSON.stringify(cultAllH.unlockedHeartMethods)}`,
    );

    // Open Cultivation (C), equip 炽锋诀 (heart-blade) & capture Heart-Method panel screenshot!
    await browser.pressKey('KeyC');
    await browser.waitForTestId('panel-cultivation');
    await browser.clickTestId('cultivation-tab-practice');
    await browser.sleep(80);
    await browser.clickTestId('cultivation-heart-heart-blade');
    await browser.sleep(90);
    assert((await getDebugState(browser)).cultivation.equippedHeartMethod === 'heart-blade', 'Equipping heart-blade failed!');
    await snap('18b-panel-heart-methods.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });
    await browser.clickTestId('cultivation-close');
    await browser.sleep(80);

    // Run 3-Wave Survival Gauntlet (wolf -> rogue -> golem)!
    await restoreHpFromBagIfLow(browser, 110);
    await interactWithHotspot(browser, 'arena-master');
    await pickDialogChoice(browser, 'start-gauntlet', 'start 3-wave survival gauntlet');
    await browser.waitForFn(() => window.__CHAPTER1_DEBUG__.getState().combat?.mode === 'gauntlet', { timeout: 6000 });
    await browser.waitForTestId('hud-combat-wave', { timeout: 3000 });
    const gauntletWin = await playCombatUntilResult(browser, {
      desiredResult: 'win',
      screenshotPath: screenshotsDir ? path.join(screenshotsDir, '19b-academy-gauntlet.png') : null,
      testDash: true,
      maxDurationMs: 140000,
    });
    if (gauntletWin.capturedShot && screenshotsDir) {
      screenshots.push(path.join(screenshotsDir, '19b-academy-gauntlet.png'));
    }
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    const stAfterGauntlet = await getDebugState(browser);
    assert(stAfterGauntlet.story.academy.gauntletCleared === true, '3-Wave Gauntlet did not clear!');
    assert(stAfterGauntlet.stats?.maxGauntletWave === 3, `Expected maxGauntletWave=3, got ${stAfterGauntlet.stats?.maxGauntletWave}`);
    assert(stAfterGauntlet.inventory.items.some((i) => i.def === 'gauntlet_medal'), 'gauntlet_medal not awarded!');

    await interactWithHotspot(browser, 'arena-master');
    await pickDialogChoice(browser, /^claim-gauntlet-/, 'claim gauntlet reward');
    await closeDialogIfOpen(browser);

    await fastTravelViaWorldMap(browser, 'old-shrine');

    // ===== STAGE 5: Mist Cave (Serpent -> Gate -> Realm 3 -> 2-Phase Final Boss w/ Wave 3 Radial Wave Polish!) =====
    await usePortal(browser, 'to-mist-cave', 'mist-cave');
    await interactWithHotspot(browser, 'cold-stone-node');
    await pickDialogChoice(browser, 'harvest-cold-stone', 'harvest cold stone');
    await closeDialogIfOpen(browser);

    await restoreHpFromBagIfLow(browser, 95);
    await interactWithHotspot(browser, 'serpent');
    await pickDialogChoice(browser, 'fight-serpent', 'fight water serpent');
    await playCombatUntilResult(browser, { desiredResult: 'win', maxDurationMs: 70000 });
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);

    await interactWithHotspot(browser, 'cave-array-gate');
    await pickDialogChoice(browser, 'gate-charm', 'open cave array gate');
    await closeDialogIfOpen(browser);

    await meditateAndBreakthrough(browser, 3);
    await restoreHpFromBagIfLow(browser, 120);

    await interactWithHotspot(browser, 'tide-boss');
    await pickDialogChoice(browser, 'fight-tide-boss', 'fight tide boss');
    await browser.waitForFn(() => Boolean(window.__CHAPTER1_DEBUG__.getState().combat?.active), { timeout: 5000 });
    assert((await getDebugState(browser)).combat.enemy.shield === 0, 'water_charm must shatter Boss Phase-1 shield');

    const bossWin = await playCombatUntilResult(browser, {
      desiredResult: 'win',
      screenshotPath: screenshotsDir ? path.join(screenshotsDir, '20-mist-cave-boss-v4.png') : null,
      preferPhase2Shot: true,
      testDash: true,
      testTalisman: true,
      maxDurationMs: 115000,
    });
    assert(bossWin.sawPhase2, 'Boss never entered Phase 2!');
    assert(bossWin.testedTalisman, 'Combat Slot 4 talisman not exercised during Boss fight!');
    if (bossWin.capturedShot && screenshotsDir) screenshots.push(path.join(screenshotsDir, '20-mist-cave-boss-v4.png'));
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.cave.cleared === true, 'Boss victory not persisted!');

    // ===== WAVE 4 NEW SCENE #14: Hidden Grotto (灵脉秘窟) -> Secret Guardian -> 太虚灵玉 (5th Secret Ending!) =====
    await usePortal(browser, 'to-hidden-grotto', 'hidden-grotto');
    await snap('20b-hidden-grotto.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });
    await interactWithHotspot(browser, 'spirit-altar');
    await pickDialogChoice(browser, 'altar-meditate', 'spirit altar meditate');
    await closeDialogIfOpen(browser);

    await restoreHpFromBagIfLow(browser, 130);
    await interactWithHotspot(browser, 'secret-guardian');
    await pickDialogChoice(browser, 'fight-guardian', 'fight secret guardian');
    const guardianWin = await playCombatUntilResult(browser, {
      desiredResult: 'win',
      screenshotPath: screenshotsDir ? path.join(screenshotsDir, '20c-secret-guardian-combat.png') : null,
      testDash: true,
      maxDurationMs: 115000,
    });
    if (guardianWin.capturedShot && screenshotsDir) {
      screenshots.push(path.join(screenshotsDir, '20c-secret-guardian-combat.png'));
    }
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.grotto.guardianDefeated === true, 'Secret Guardian not marked defeated!');

    await interactWithHotspot(browser, 'jade-reliquary');
    await pickDialogChoice(browser, 'claim-taixu-jade', 'claim taixu jade');
    await closeDialogIfOpen(browser);
    assert(
      (await getDebugState(browser)).inventory.items.some((i) => i.def === 'taixu_jade'),
      '太虚灵玉 (taixu_jade) not granted from jade-reliquary!',
    );

    // ===== WAVE 5 NEW SCENE #15: Medicinal Valley (药王幽谷) — Side Quest 11 + Live Q Companion Assist + 4th Heart-Method + Jiuzhuan Pill! =====
    await fastTravelViaWorldMap(browser, 'herb-slope');
    await usePortal(browser, 'to-medicinal-valley', 'medicinal-valley');
    await snap('20d-medicinal-valley.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });
    await interactWithHotspot(browser, 'valley-hermit');
    await browser.waitForFn(
      () => {
        const img = document.querySelector('[data-testid="dialog-portrait"] img.ui-dialog__portrait-painted');
        return Boolean(img && img.complete && img.naturalWidth >= 256);
      },
      { timeout: 3000, label: 'painted hermit.webp portrait in valley-hermit dialog' },
    );
    await pickDialogChoice(browser, 'accept-valley-quest', 'accept medicinal valley quest');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'herb-pool');
    await pickDialogChoice(browser, 'pool-soak', 'soak in medicinal herb pool');
    await closeDialogIfOpen(browser);

    await restoreHpFromBagIfLow(browser, 130);
    await interactWithHotspot(browser, 'venom-toad');
    await pickDialogChoice(browser, 'fight-toad', 'fight venom toad');
    const toadWin = await playCombatUntilResult(browser, {
      desiredResult: 'win',
      screenshotPath: screenshotsDir ? path.join(screenshotsDir, '20e-venom-toad-combat.png') : null,
      testDash: true,
      testCompanion: true,
      maxDurationMs: 115000,
    });
    assert(toadWin.testedCompanion, 'Wave 5 Companion Assist (KeyQ) did not trigger during Venom Toad combat!');
    if (toadWin.capturedShot && screenshotsDir) {
      screenshots.push(path.join(screenshotsDir, '20e-venom-toad-combat.png'));
    }
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.valley?.toadStatus === 'cleared', 'Venom Toad not marked cleared!');
    assert(
      (await getDebugState(browser)).stats?.companionAssists >= 1,
      'stats.companionAssists not incremented after Q assist!',
    );

    await interactWithHotspot(browser, 'rare-herb-node');
    await pickDialogChoice(browser, 'harvest-red-lotus', 'harvest red lotus');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'valley-hermit');
    await pickDialogChoice(browser, 'deliver-red-lotus', 'deliver red lotus to hermit');
    await closeDialogIfOpen(browser);
    assert(
      (await getDebugState(browser)).cultivation.unlockedHeartMethods?.includes('heart-spring'),
      '4th Heart-Method heart-spring not unlocked!',
    );
    assert(
      (await getDebugState(browser)).inventory.items.some((i) => i.def === 'jiuzhuan_pill'),
      'jiuzhuan_pill not awarded by valley-hermit!',
    );

    // Equip 4th Heart-Method (青木回春诀) in Cultivation (C) & audit panel height <= 70%
    await browser.pressKey('KeyC');
    await browser.waitForTestId('panel-cultivation');
    await browser.clickTestId('cultivation-tab-practice');
    await browser.sleep(80);
    await browser.clickTestId('cultivation-heart-heart-spring');
    await browser.sleep(90);
    assert(
      (await getDebugState(browser)).cultivation.equippedHeartMethod === 'heart-spring',
      'Equipping 4th Heart-Method heart-spring failed!',
    );
    await snap('20f-panel-heart-spring.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });
    await browser.clickTestId('cultivation-close');
    await browser.sleep(80);

    // Consume jiuzhuan_pill from Bag (B) for permanent +15 Max HP / +15 Max Qi!
    const prePillSt = await getDebugState(browser);
    const maxHpPrePill = prePillSt.loadout?.maxHp ?? prePillSt.hero.hp;
    const maxQiPrePill = prePillSt.loadout?.maxQi ?? prePillSt.hero.qi;
    await browser.pressKey('KeyB');
    await browser.waitForTestId('panel-bag');
    await browser.clickTestId('bag-item-jiuzhuan_pill');
    await browser.sleep(70);
    await browser.clickTestId('bag-action-use');
    await browser.sleep(100);
    const postPillSt = await getDebugState(browser);
    assert(
      (postPillSt.loadout?.maxHp ?? 0) >= maxHpPrePill + 15 &&
        (postPillSt.loadout?.maxQi ?? 0) >= maxQiPrePill + 15,
      `jiuzhuan_pill did not boost permanent maxHp/maxQi (${maxHpPrePill}/${maxQiPrePill} -> ${postPillSt.loadout?.maxHp}/${postPillSt.loadout?.maxQi})!`,
    );
    if ((await getDebugState(browser))?.openPanel === 'bag') {
      await browser.clickTestId('bag-close');
    }
    await browser.sleep(80);

    // ===== WAVE 5 NEW SCENE #16: Moon Bridge (断桥古渡) — Side Quest 12 + Guqin 4-Beat Puzzle (1–5) + Night Shadow Assassin! =====
    await fastTravelViaWorldMap(browser, 'old-shrine');
    await usePortal(browser, 'to-moon-bridge', 'moon-bridge');
    if (!['dusk', 'night'].includes((await getDebugState(browser)).clock?.slot)) {
      await interactWithHotspot(browser, 'zither-stone');
      await pickDialogChoice(browser, 'wait-to-dusk', 'wait until dusk at moon bridge');
      await closeDialogIfOpen(browser);
    }
    await snap('20g-moon-bridge.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    await interactWithHotspot(browser, 'zither-cultivator');
    await pickDialogChoice(browser, 'start-zither', 'start guqin 4-beat puzzle');
    await browser.waitForTestId('panel-zither', { timeout: 4000 });
    await browser.waitForTestId('zither-pattern', { timeout: 2500 });
    await browser.waitForFn(
      () => {
        const img = document.querySelector('[data-testid="panel-zither"] img.ui-dialog__portrait-painted');
        return Boolean(img && img.complete && img.naturalWidth >= 256);
      },
      { timeout: 3000, label: 'painted zither.webp portrait in panel-zither' },
    );
    await assertStyledButton(browser, '[data-testid="zither-note-0"]', 'Guqin note 0 button');
    await snap('20h-panel-zither.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });

    // Play both 4-beat phases via real keyboard shortcuts 1..5 ([0,2,3,4] -> [4,3,2,1])!
    const zitherKeys = ['Digit1', 'Digit3', 'Digit4', 'Digit5', 'Digit5', 'Digit4', 'Digit3', 'Digit2'];
    for (const keyCode of zitherKeys) {
      await browser.pressKey(keyCode);
      await browser.sleep(95);
    }
    assert((await getDebugState(browser)).story.moonBridge?.zitherSolved === true, 'Guqin 4-beat puzzle (keys 1-5) did not solve!');
    assert(
      (await getDebugState(browser)).inventory.items.some((i) => i.def === 'star_pendant'),
      'star_pendant (星辉佩) not awarded after Guqin puzzle!',
    );
    await browser.clickTestId('zither-close');
    await browser.sleep(90);

    if ((await getDebugState(browser)).clock?.slot !== 'night') {
      await interactWithHotspot(browser, 'zither-cultivator');
      await pickDialogChoice(browser, 'wait-to-night', 'wait until night for shadow assassin');
      await closeDialogIfOpen(browser);
    }
    await restoreHpFromBagIfLow(browser, 140);
    await interactWithHotspot(browser, 'shadow-assassin');
    await pickDialogChoice(browser, 'fight-assassin', 'fight shadow assassin');
    const assassinWin = await playCombatUntilResult(browser, {
      desiredResult: 'win',
      screenshotPath: screenshotsDir ? path.join(screenshotsDir, '20i-shadow-assassin-combat.png') : null,
      testDash: true,
      maxDurationMs: 115000,
    });
    if (assassinWin.capturedShot && screenshotsDir) {
      screenshots.push(path.join(screenshotsDir, '20i-shadow-assassin-combat.png'));
    }
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.moonBridge?.assassinDefeated === true, 'Shadow Assassin not marked defeated!');

    // ===== STAGE 6: Claim all 3 Bounties + Herb Delivery + Realm-3 Master Peak Trial -> River Pier -> Ferry Deck -> Epilogue! =====
    await fastTravelViaWorldMap(browser, 'south-street');
    await advanceClockToSlotViaMeditation(browser, ['morning', 'noon', 'dusk']);

    // Claim all 3 completed bounties via Bounty Board UI!
    await interactWithHotspot(browser, 'noticeboard');
    await pickDialogChoice(browser, 'open-bounty', 'open bounty board to claim');
    await browser.waitForTestId('panel-bounty');
    for (const bid of ['bounty-wolf', 'bounty-rogue', 'bounty-shrine']) {
      await browser.clickTestId(`bounty-action-${bid}`);
      await browser.sleep(70);
    }
    await browser.clickTestId('bounty-close');
    await browser.sleep(80);
    const claimedBounties = Object.values((await getDebugState(browser)).story.bounties || {}).filter(
      (b) => b === 'claimed' || b?.status === 'claimed',
    ).length;
    assert(claimedBounties >= 3, `Expected 3 claimed bounties, got ${claimedBounties}`);

    await interactWithHotspot(browser, 'herb');
    await pickDialogChoice(browser, 'deliver-herb-bundle', 'deliver 3 herbs');
    await closeDialogIfOpen(browser);

    // Toggle Wave 4 Challenge Mode (问道险途) via Settings before Realm-3 Master Peak Trial!
    await fastTravelViaWorldMap(browser, 'courtyard');
    await browser.pressKey('Escape');
    await browser.waitForTestId('panel-pause');
    await browser.clickTestId('pause-settings');
    await browser.waitForTestId('panel-settings');
    await browser.waitForTestId('settings-controls', { timeout: 2500 });
    await browser.clickTestId('settings-difficulty-toggle');
    await browser.sleep(90);
    assert((await getDebugState(browser)).settings?.difficulty === 'challenge', 'settings-difficulty-toggle did not enable challenge mode!');
    await snap('20j-panel-settings-v7.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });
    await browser.clickSelector('[data-testid="panel-settings"] .ui-close-btn');
    await browser.waitForFn(() => window.__CHAPTER1_DEBUG__.getState().openPanel === null, { timeout: 3000 });
    await browser.sleep(80);

    // Realm-3 Master Peak Trial (master-peak) in Courtyard (under Challenge Mode!)
    await restoreHpFromBagIfLow(browser, 140);
    await interactWithHotspot(browser, 'master');
    await pickDialogChoice(browser, 'start-peak-trial', 'master peak trial');
    await playCombatUntilResult(browser, { desiredResult: 'win', maxDurationMs: 120000 });
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.lesson.peakTrialWon === true, 'Realm-3 Master Peak Trial not marked won!');
    assert((await getDebugState(browser)).stats?.challengeVictories >= 1, 'Challenge victory telemetry not incremented!');

    // Wave 7: 5-Wave Master Gauntlet (五关宗师演武 -> 9th Seal gauntlet-master!) + Storyteller Reactive Deed Praise!
    await fastTravelViaWorldMap(browser, 'academy-hall');
    await restoreHpFromBagIfLow(browser, 150);
    await interactWithHotspot(browser, 'arena-master');
    await pickDialogChoice(browser, 'start-master-gauntlet', 'start 5-wave master gauntlet');
    await browser.waitForFn(
      () => window.__CHAPTER1_DEBUG__.getState().combat?.mode === 'master-gauntlet',
      { timeout: 6000, label: 'master-gauntlet start' },
    );
    await browser.waitForTestId('hud-combat-wave', { timeout: 3000 });
    await playCombatUntilResult(browser, {
      desiredResult: 'win',
      testDash: true,
      maxDurationMs: 180000,
    });
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    const stAfterMasterG = await getDebugState(browser);
    assert(stAfterMasterG.story.academy?.masterGauntletCleared === true, '5-Wave Master Gauntlet did not clear!');
    assert(stAfterMasterG.stats?.maxGauntletWave === 5, `Expected maxGauntletWave=5, got ${stAfterMasterG.stats?.maxGauntletWave}`);

    // Visit Tea House Storyteller for Wave 7 World-Reactive Deed Tale (听新段子)!
    await fastTravelViaWorldMap(browser, 'tea-house');
    await interactWithHotspot(browser, 'storyteller');
    await pickDialogChoice(browser, 'hear-hero-tale', 'hear storyteller reactive hero tale');
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.teaHouse?.heroTaleHeard === true, 'Storyteller reactive hero tale not recorded!');

    // Verify Wave 7 9/9 Milestone Seals 3×3 strip in Journal (J -> 经历)!
    const stAllSeals = await getDebugState(browser);
    assert((stAllSeals.seals?.length || 0) === 9, `Expected 9/9 Milestone Seals unlocked, got ${JSON.stringify(stAllSeals.seals)}`);
    await browser.pressKey('KeyJ');
    await browser.waitForTestId('panel-journal');
    await browser.clickTestId('journal-tab-records');
    await browser.sleep(90);
    await browser.waitForTestId('journal-seals', { timeout: 2500 });
    const sealBadgeCount = await browser.evaluate(
      () => document.querySelectorAll('[data-testid^="seal-badge-"]').length,
    );
    assert(sealBadgeCount === 9, `Expected 9 seal-badge-* elements in journal-seals, found ${sealBadgeCount}`);
    await snap('20k-panel-seals-v7.png', { checkCoverage: false, checkPanelHeight: true, checkCharLimits: true });
    await browser.clickTestId('journal-close');
    await browser.sleep(80);

    // River Pier: verify dimmed [E] 登舟甲板 is hidden before boarding unlocks!
    await fastTravelViaWorldMap(browser, 'river-pier');
    const lockedDeckPromptVisible = await browser.evaluate(() => {
      const el = document.querySelector('[data-testid="prompt-portal-to-ferry-deck"]');
      if (!el) return false;
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    });
    assert(!lockedDeckPromptVisible, 'Locked prompt-portal-to-ferry-deck should be hidden before boarding unlocks!');
    await snap('21-river-pier-v4.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    await interactWithHotspot(browser, 'boatman');
    await pickDialogChoice(browser, 'cure-boatman', 'cure boatman');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'cargo-tally');
    await pickDialogChoice(browser, 'work-shift', 'cargo tally work shift');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'farewell-guest');
    await pickDialogChoice(browser, 'farewell-talk', 'farewell guest talk');
    await closeDialogIfOpen(browser);

    await interactWithHotspot(browser, 'boatman');
    await pickDialogChoice(browser, 'board-cured', 'board onto ferry deck');
    await browser.waitForFn(
      () => window.__CHAPTER1_DEBUG__?.getState?.()?.story?.scene === 'ferry-deck',
      { timeout: 6000, label: 'scene transition to ferry-deck' },
    );
    await browser.sleep(200);
    await snap('22-ferry-deck-v4.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    await interactWithHotspot(browser, 'deck-rail');
    await pickDialogChoice(browser, 'gaze-river', 'gaze at river');
    await closeDialogIfOpen(browser);
    await interactWithHotspot(browser, 'deck-captain');
    const departure = formatClockLabel((await getDebugState(browser)).clock);
    await pickDialogChoice(browser, 'depart-sail', 'depart sail to epilogue');

    await browser.waitForTestId('screen-epilogue', { timeout: 6000 });
    await browser.waitForTestId('epilogue-chronicle');
    await browser.clickTestId('epilogue-read');
    await browser.clickTestId('epilogue-section-quests');
    await browser.waitForTestId('epilogue-side-badges');
    await browser.clickTestId('epilogue-section-combat');
    await browser.waitForTestId('epilogue-combat-stats');
    await browser.clickTestId('epilogue-section-story');
    await assertStyledButton(browser, '[data-testid="epilogue-stay"]', 'Epilogue stay button');
    await assertStyledButton(browser, '[data-testid="epilogue-new-game"]', 'Epilogue new-game button');

    const epCheck = await browser.evaluate(() => {
      const st = window.__CHAPTER1_DEBUG__.getState();
      return {
        endingId: st.epilogue?.ending?.id,
        endingTitle: st.epilogue?.endingTitle,
        clockLabel: st.epilogue?.clockLabel,
        realmLevel: st.epilogue?.realmLevel,
        sideQuestCount: st.epilogue?.sideQuests?.length || 0,
        sealsCount: st.epilogue?.seals?.count || 0,
        sealsTotal: st.epilogue?.seals?.total || 0,
        caveCleared: st.epilogue?.caveOutcome?.cleared,
        combatStats: st.epilogue?.combatStats || null,
        companionBond: st.epilogue?.companionBond || null,
        farewells: st.epilogue?.farewells || [],
        text: document.querySelector('[data-testid="epilogue-chronicle"]')?.innerText || '',
      };
    });
    assert(epCheck.endingId === 'secret-ascend', `Expected 5th Secret Ending secret-ascend, got ${epCheck.endingId}`);
    assert(epCheck.endingTitle === '问道凌云', `Expected endingTitle 问道凌云, got ${epCheck.endingTitle}`);
    assert(epCheck.clockLabel === departure, `Expected ${departure} departure clock, got ${epCheck.clockLabel}`);
    assert(epCheck.realmLevel === 3, `Expected epilogue realmLevel=3, got ${epCheck.realmLevel}`);
    assert(epCheck.sideQuestCount === 12, `Expected 12 completed side quests in epilogue, got ${epCheck.sideQuestCount}`);
    assert(epCheck.sealsCount === 9 && epCheck.sealsTotal === 9, `Expected 9/9 Milestone Seals in epilogue, got ${epCheck.sealsCount}/${epCheck.sealsTotal}`);
    assert(epCheck.combatStats?.maxGauntletWave === 5, `Expected epilogue maxGauntletWave=5, got ${JSON.stringify(epCheck.combatStats)}`);
    assert(epCheck.combatStats?.companionAssists >= 1, `Expected epilogue companionAssists>=1, got ${JSON.stringify(epCheck.combatStats)}`);
    assert(epCheck.combatStats?.difficulty === 'challenge', `Expected challenge badge in epilogue stats, got ${JSON.stringify(epCheck.combatStats)}`);
    assert(Boolean(epCheck.companionBond?.line), `Expected companionBond in epilogue, got ${JSON.stringify(epCheck.companionBond)}`);
    assert(epCheck.farewells.includes('陆沉舟'), `Expected 陆沉舟 in farewells, got ${JSON.stringify(epCheck.farewells)}`);
    assert(epCheck.text.includes('初战落败，再战获胜'), 'Expected restored comma in 初战落败，再战获胜');

    await snap('23-epilogue-v7.png', { checkCoverage: true, checkPanelHeight: true, checkCharLimits: true });

    // Strict Save Rollback + Wave 6 DELETE_SAVE check!
    await browser.clickTestId('epilogue-menu');
    await browser.waitForTestId('screen-menu');
    await browser.clickTestId('menu-load');
    await browser.waitForTestId('panel-saves');
    // Delete auto-save slot if present (keeping earlySlotId intact for rollback!)
    const autoSlotId = await browser.evaluate((keepId) => {
      const delBtns = [...document.querySelectorAll('[data-testid^="save-delete-"]')];
      const target = delBtns.find((b) => b.getAttribute('data-testid') !== `save-delete-${keepId}`);
      return target ? target.getAttribute('data-testid').slice('save-delete-'.length) : null;
    }, earlySlotId);
    if (autoSlotId) {
      await browser.clickTestId(`save-delete-${autoSlotId}`);
      await browser.sleep(100);
      const stillThere = await browser.evaluate(
        (sid) => Boolean(document.querySelector(`[data-testid="save-slot-${sid}"]`)),
        autoSlotId,
      );
      assert(!stillThere, `DELETE_SAVE did not remove slot ${autoSlotId} from panel-saves!`);
    }
    await browser.clickSelector(`[data-testid="save-slot-${earlySlotId}"] button.ui-btn--primary`);
    await browser.waitForTestId('hud-root');

    const rolledBack = await getDebugState(browser);
    assert(rolledBack.story.scene === 'courtyard', `Strict rollback scene failed: ${rolledBack.story.scene}`);
    assert(rolledBack.cultivation.realm === 1, `Strict rollback leaked realm=${rolledBack.cultivation.realm}`);
    assert(rolledBack.cultivation.equippedHeartMethod === null, 'Strict rollback leaked equippedHeartMethod!');
    assert(rolledBack.cultivation.activeCompanion === null, 'Strict rollback leaked activeCompanion!');
    assert(
      !(rolledBack.seals || []).includes('gauntlet-champ') &&
        !(rolledBack.seals || []).includes('gauntlet-master') &&
        !(rolledBack.seals || []).includes('tide-calmer') &&
        !(rolledBack.seals || []).includes('challenge-master'),
      `Strict rollback leaked late-game seals: ${JSON.stringify(rolledBack.seals)}`,
    );
    assert(rolledBack.stats?.maxGauntletWave === 0, `Strict rollback leaked maxGauntletWave=${rolledBack.stats?.maxGauntletWave}`);
    assert(rolledBack.stats?.companionAssists === 0, `Strict rollback leaked companionAssists=${rolledBack.stats?.companionAssists}`);
    assert(rolledBack.story.cave.bossDefeated === false, 'Strict rollback leaked cave.bossDefeated=true!');
    assert(rolledBack.story.academy?.gauntletCleared === false, 'Strict rollback leaked academy.gauntletCleared=true!');
    assert(rolledBack.story.grotto?.guardianDefeated === false, 'Strict rollback leaked grotto.guardianDefeated=true!');
    assert(rolledBack.story.valley?.toadStatus !== 'cleared', 'Strict rollback leaked valley.toadStatus=cleared!');
    assert(rolledBack.story.moonBridge?.zitherSolved === false, 'Strict rollback leaked moonBridge.zitherSolved=true!');
    assert(rolledBack.story.teaHouse?.debateWon === false, 'Strict rollback leaked teaHouse.debateWon=true!');
    assert(rolledBack.story.cliffPavilion?.duelWon === false, 'Strict rollback leaked cliffPavilion.duelWon=true!');
    assert(
      !rolledBack.inventory.items.some((i) => i.def === 'water_charm' || i.def === 'lotus_seal' || i.def === 'tea_letter' || i.def === 'taixu_jade' || i.def === 'gauntlet_medal' || i.def === 'star_pendant' || i.def === 'jiuzhuan_pill' || i.def === 'red_lotus'),
      'Strict rollback leaked late-game items!',
    );

    const errs = browser.getErrors();
    return {
      ok:
        errs.consoleErrors.length === 0 &&
        errs.pageErrors.length === 0 &&
        errs.networkFailures.length === 0 &&
        audits.every((a) => a.ok),
      modeLabel,
      ending: epCheck.endingId,
      endingTitle: epCheck.endingTitle,
      epilogueClock: epCheck.clockLabel,
      sideQuests: epCheck.sideQuestCount,
      bossMetrics: {
        sawPhase2: bossWin.sawPhase2,
        sawSafeRing: bossWin.sawSafeRing,
        sawDebuff: bossWin.sawDebuff || rivalWin.sawDebuff,
        testedDash: bossWin.testedDash,
        testedTalisman: bossWin.testedTalisman,
        usedMultiSlot: bossWin.usedMultiSlot,
      },
      errors: errs,
      audits,
      screenshots,
    };
  } catch (err) {
    try {
      const dbg = await getDebugState(browser);
      const domDiag = await browser.evaluate(
        () =>
          new Promise((resolve) => {
            let rafTicks = 0;
            const t0 = performance.now();
            function tick() {
              rafTicks++;
              if (performance.now() - t0 < 250) requestAnimationFrame(tick);
            }
            requestAnimationFrame(tick);
            setTimeout(() => {
              const layer = document.querySelector('.ui-panel-layer');
              const child = layer?.firstElementChild || null;
              const r = child?.getBoundingClientRect();
              resolve({
                vis: document.visibilityState,
                rafTicks250ms: rafTicks,
                rootScreen: document.querySelector('#ui-root')?.dataset?.screen || null,
                layerHidden: layer?.hidden ?? null,
                layerDisplay: layer ? getComputedStyle(layer).display : null,
                layerChildren: layer?.childElementCount ?? null,
                layerTag: child?.getAttribute?.('data-testid') || null,
                childRect: r ? { w: Math.round(r.width), h: Math.round(r.height) } : null,
                childOpacity: child ? getComputedStyle(child).opacity : null,
                childDisplay: child ? getComputedStyle(child).display : null,
              });
            }, 260);
          }),
      );
      console.error(
        '[E2E STATE ON ERROR]',
        JSON.stringify({
          screen: dbg?.screen,
          scene: dbg?.story?.scene,
          clock: dbg?.clock,
          realm: dbg?.cultivation?.realm,
          xp: dbg?.cultivation?.xp,
          openPanel: dbg?.openPanel,
          dialog: dbg?.activeDialog?.hotspotId,
          combat: dbg?.combat
            ? {
                active: dbg.combat.active,
                paused: dbg.combat.paused,
                started: dbg.combat.started,
                time: Number((dbg.combat.time || 0).toFixed(2)),
                enemyId: dbg.combat.enemyId,
                phase: dbg.combat.enemy?.phase,
                hp: dbg.combat.player?.hp,
                qi: Number((dbg.combat.player?.qi || 0).toFixed(1)),
                compCd: Number((dbg.combat.player?.companionCooldown || 0).toFixed(1)),
                ehp: dbg.combat.enemy?.hp,
                eshield: dbg.combat.enemy?.shield,
              }
            : null,
          hero: dbg?.hero ? { x: Math.round(dbg.hero.x), y: Math.round(dbg.hero.y), hp: dbg.hero.hp } : null,
          domDiag,
          errors: browser.getErrors(),
        }),
      );
    } catch {
      // ignore
    }
    throw err;
  } finally {
    await browser.close();
  }
}

async function runAlternateNonCombatAndOvertimeFlow(url, { screenshotsDir = null } = {}) {
  const browser = await launchBrowser({ width: 1280, height: 720, disableWebGL: false });
  try {
    await browser.goto(url);
    await waitForBoot(browser);

    await openCityCreation(browser);
    await browser.sleep(150);
    await browser.setInputValue('creation-name-input', '沈青舟');
    await browser.clickTestId('creation-confirm');
    await browser.waitForTestId('hud-root');

    await interactWithHotspot(browser, 'master');
    if ((await getDebugState(browser)).openPanel !== 'folio') {
      await pickDialogChoice(browser, /folio|pick|art|择术|请教|选术|八门/i, 'open folio');
    }
    await browser.waitForTestId('panel-folio');
    await browser.clickTestId('folio-art-sword');
    await browser.clickTestId('folio-confirm');
    await closeDialogIfOpen(browser);

    await browser.pressKey('KeyB');
    await browser.waitForTestId('panel-bag');
    await browser.clickTestId('bag-item-text.sword');
    await browser.clickTestId('bag-action-learn');
    await browser.sleep(90);
    if ((await getDebugState(browser))?.openPanel === 'bag') {
      await browser.clickTestId('bag-close');
    }

    if (!(await getDebugState(browser))?.combat?.active) {
      await interactWithHotspot(browser, 'master');
      await pickDialogChoice(browser, /spar|fight|试手|切磋|演练|开课/i, 'start spar');
    }
    await playCombatUntilResult(browser, { desiredResult: 'lose' });
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);

    await interactWithHotspot(browser, 'master');
    await pickDialogChoice(browser, 'farewell', 'farewell');
    await closeDialogIfOpen(browser);

    await usePortal(browser, 'to-south-street', 'south-street');
    await interactWithHotspot(browser, 'herb');
    await pickDialogChoice(browser, 'token', 'herb remedy');
    await closeDialogIfOpen(browser);

    await usePortal(browser, 'to-herb-slope', 'herb-slope');
    await interactWithHotspot(browser, 'wolf');
    await pickDialogChoice(browser, /remedy|decoy|deter|安神|草包/i, 'non-combat wolf resolution');
    await closeDialogIfOpen(browser);

    const stSlope = await getDebugState(browser);
    assert(stSlope.story.slope.status === 'resolved', `Non-combat resolution failed: ${stSlope.story.slope.status}`);
    assert(stSlope.story.slope.resolution !== 'combat', `Expected non-combat resolution, got ${stSlope.story.slope.resolution}`);

    // Overtime Zero-Softlock Verification + Wave 6 Day-Transition Interlude check!
    await browser.pressKey('KeyC');
    await browser.waitForTestId('panel-cultivation');
    await browser.clickTestId('cultivation-tab-practice');
    let sawDayTransition = false;
    for (let i = 0; i < 14; i++) {
      await browser.clickTestId('cultivation-meditate-btn');
      await browser.sleep(50);
      const stLoop = await getDebugState(browser);
      if (stLoop.dayTransition) {
        sawDayTransition = true;
      }
    }
    assert(sawDayTransition, 'Wave 6 Day-Transition Interlude never triggered on night -> morning crossing!');
    const clk1 = (await getDebugState(browser)).clock;
    assert(clk1.day === 3 && clk1.overtime === true, `Expected overtime day=3, got ${JSON.stringify(clk1)}`);
    const slotBefore = clk1.slot;
    await browser.clickTestId('cultivation-meditate-btn');
    await browser.sleep(50);
    const clk2 = (await getDebugState(browser)).clock;
    assert(clk2.day === 3 && clk2.overtime === true && clk2.slot !== slotBefore, 'Overtime clock failed to cycle slots!');
    await browser.clickTestId('cultivation-close');
    await browser.sleep(80);

    // Wave 6 Skipped-Cave Ferry Deck Consequence Branch: ferry-remnant (13th enemy) ambush!
    await usePortal(browser, 'to-river-pier', 'river-pier');
    await interactWithHotspot(browser, 'boarding-plank');
    await pickDialogChoice(browser, 'board-vouch', 'board ferry deck skipping mist cave');
    await browser.waitForFn(
      () => window.__CHAPTER1_DEBUG__?.getState?.()?.story?.scene === 'ferry-deck',
      { timeout: 6000, label: 'scene transition to ferry-deck (skipped cave)' },
    );
    await browser.sleep(160);
    await interactWithHotspot(browser, 'deck-captain');
    await pickDialogChoice(browser, 'depart-sail', 'trigger ferry-remnant ambush on skipped cave');
    await browser.waitForFn(
      () => window.__CHAPTER1_DEBUG__?.getState?.()?.combat?.enemyId === 'ferry-remnant',
      { timeout: 6000, label: 'ferry-remnant ambush start' },
    );
    const remnantShot = screenshotsDir ? path.join(screenshotsDir, '25-ferry-remnant-combat-v7.png') : null;
    await playCombatUntilResult(browser, {
      desiredResult: 'win',
      screenshotPath: remnantShot,
      testDash: true,
      testCompanion: true,
      maxDurationMs: 115000,
    });
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);
    assert((await getDebugState(browser)).story.ferry?.remnantDefeated === true, 'ferry-remnant victory not persisted!');

    await interactWithHotspot(browser, 'deck-captain');
    await pickDialogChoice(browser, 'depart-sail', 'sail cleanly after defeating ferry-remnant');
    await browser.waitForTestId('screen-epilogue', { timeout: 6000 });
    const remnantEpilogue = (await getDebugState(browser)).epilogue;
    assert(remnantEpilogue?.ferryRemnantDefeated === true, 'epilogue.ferryRemnantDefeated not set!');

    const errs = browser.getErrors();
    return {
      ok: errs.consoleErrors.length === 0 && errs.pageErrors.length === 0 && errs.networkFailures.length === 0,
      resolution: stSlope.story.slope.resolution,
      sawDayTransition,
      ferryRemnantDefeated: true,
      overtimeClock: clk2,
      errors: errs,
    };
  } finally {
    await browser.close();
  }
}

async function runCanvas2DFallbackFlow(url, { screenshotsDir }) {
  const browser = await launchBrowser({ width: 1280, height: 720, disableWebGL: true });
  try {
    await browser.goto(url);
    await waitForBoot(browser);

    await openCityCreation(browser);
    await browser.sleep(150);
    await browser.clickTestId('creation-confirm');
    await browser.waitForTestId('hud-root');

    const rendererMode = await browser.evaluate(() => window.__CHAPTER1_DEBUG__.getRendererMode());
    assert(rendererMode === 'canvas2d', `Expected rendererMode=canvas2d with WebGL disabled, got ${rendererMode}`);

    const checkCanvasPainted = async (label) => {
      const check = await browser.evaluate(() => {
        const canvas = document.querySelector('#stage-root canvas');
        if (!canvas) return { ok: false, reason: 'no canvas' };
        const ctx = canvas.getContext('2d');
        if (!ctx) return { ok: false, reason: 'no 2d context' };
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let nonBlack = 0;
        const total = canvas.width * canvas.height;
        for (let i = 0; i < data.length; i += 16) {
          if (data[i] > 12 || data[i + 1] > 12 || data[i + 2] > 12) nonBlack++;
        }
        return { ok: nonBlack / (total / 4) > 0.3, ratio: +(nonBlack / (total / 4)).toFixed(3) };
      });
      assert(check.ok, `Canvas 2D fallback ${label} appears blank: ${JSON.stringify(check)}`);
      return check;
    };

    const courtyardPaint = await checkCanvasPainted('courtyard');

    const p0 = (await getDebugState(browser)).hero;
    await browser.holdKey('KeyD', 220);
    const p1 = (await getDebugState(browser)).hero;
    assert(Math.hypot(p1.x - p0.x, p1.y - p0.y) > 10, 'Movement failed in Canvas 2D fallback');

    let shotPath = null;
    if (screenshotsDir) {
      shotPath = path.join(screenshotsDir, '24-fallback-canvas2d-v7.png');
      await browser.screenshot(shotPath);
    }

    await usePortal(browser, 'to-family-hall', 'family-hall');
    const hallPaint = await checkCanvasPainted('family-hall');
    await usePortal(browser, 'to-courtyard', 'courtyard');

    await interactWithHotspot(browser, 'master');
    if ((await getDebugState(browser)).openPanel !== 'folio') {
      await pickDialogChoice(browser, /folio|pick|art|择术|请教|选术|八门/i, 'fallback folio');
    }
    await browser.waitForTestId('panel-folio');
    await browser.clickTestId('folio-art-sword');
    await browser.clickTestId('folio-confirm');
    await closeDialogIfOpen(browser);

    await browser.pressKey('KeyB');
    await browser.waitForTestId('panel-bag');
    await browser.clickTestId('bag-item-text.sword');
    await browser.clickTestId('bag-action-learn');
    await browser.sleep(90);
    if ((await getDebugState(browser))?.openPanel === 'bag') {
      await browser.clickTestId('bag-close');
    }
    if (!(await getDebugState(browser))?.combat?.active) {
      await interactWithHotspot(browser, 'master');
      await pickDialogChoice(browser, /spar|fight|试手|切磋|演练|开课/i, 'fallback spar');
    }
    await playCombatUntilResult(browser, { desiredResult: 'lose' });
    await browser.waitForFn(() => !window.__CHAPTER1_DEBUG__.getState().combat?.active, { timeout: 5000 });
    await closeDialogIfOpen(browser);

    await interactWithHotspot(browser, 'master');
    await pickDialogChoice(browser, 'farewell', 'fallback farewell');
    await closeDialogIfOpen(browser);

    await usePortal(browser, 'to-south-street', 'south-street');
    const streetPaint = await checkCanvasPainted('south-street');
    await usePortal(browser, 'to-tea-house', 'tea-house');
    const teaPaint = await checkCanvasPainted('tea-house');
    await usePortal(browser, 'to-academy-hall', 'academy-hall');
    const academyPaint = await checkCanvasPainted('academy-hall');
    await usePortal(browser, 'to-tea-house', 'tea-house');
    await usePortal(browser, 'to-craft-lane', 'craft-lane');
    const craftPaint = await checkCanvasPainted('craft-lane');

    const errs = browser.getErrors();
    return {
      ok: errs.consoleErrors.length === 0 && errs.pageErrors.length === 0 && errs.networkFailures.length === 0,
      rendererMode,
      courtyardPaint,
      hallPaint,
      streetPaint,
      teaPaint,
      academyPaint,
      craftPaint,
      screenshot: shotPath,
      errors: errs,
    };
  } finally {
    await browser.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const modeArg = args.find((a) => a.startsWith('--mode='))?.split('=')[1] || 'all';
  const screenshotsDir = args.find((a) => a.startsWith('--screenshots-dir='))?.split('=')[1] || null;

  const summary = { ok: true, results: {} };
  let server = null;

  try {
    if (modeArg === 'dist' || modeArg === 'all' || modeArg === 'fallback' || modeArg === 'noncombat') {
      assert(fs.existsSync(DIST_DIR), `dist/ not found at ${DIST_DIR}. Run npm run build first.`);
      server = await startStaticServer(DIST_DIR);
    }

    if (modeArg === 'dist' || modeArg === 'all') {
      console.log('[E2E] Running full Wave 7 16-scene 12-side-quest + 8 NPC Portraits + Companion Cut-In + 5-Wave Master Gauntlet + 9/9 Seals + Challenge + 5th Ending campaign on Vite dist...');
      summary.results.dist = await runWave3Campaign(server.url, {
        screenshotsDir,
        modeLabel: 'dist',
        fullCampaign: true,
      });
      if (!summary.results.dist.ok) summary.ok = false;
    }

    if (modeArg === 'noncombat' || modeArg === 'all') {
      console.log('[E2E] Running non-combat + overtime + Day-Transition + skipped-cave ferry-remnant deck defense flow...');
      summary.results.nonCombatAndOvertime = await runAlternateNonCombatAndOvertimeFlow(server.url, { screenshotsDir });
      if (!summary.results.nonCombatAndOvertime.ok) summary.ok = false;
    }

    if (modeArg === 'fallback' || modeArg === 'all') {
      console.log('[E2E] Running WebGL-disabled Canvas 2D fallback across v1+v2+v3+v4+v5+v6 scenes...');
      summary.results.fallback = await runCanvas2DFallbackFlow(server.url, { screenshotsDir });
      if (!summary.results.fallback.ok) summary.ok = false;
    }

    if (modeArg === 'offline' || modeArg === 'all') {
      assert(fs.existsSync(OFFLINE_HTML), `Offline file not found: ${OFFLINE_HTML}. Run npm run offline first.`);
      const fileUrl = pathToFileURL(OFFLINE_HTML).href;
      console.log(`[E2E] Running Wave 7 offline single-file HTML verification (${fileUrl})...`);
      summary.results.offline = await runWave3Campaign(fileUrl, {
        screenshotsDir: null,
        modeLabel: 'offline',
        fullCampaign: false,
      });
      if (!summary.results.offline.ok) summary.ok = false;
    }
  } finally {
    if (server) await server.close();
  }

  console.log(JSON.stringify(summary, null, 2));
  if (!summary.ok) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[E2E FATAL]', err);
  process.exit(1);
});
