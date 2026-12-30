/**
 * Real-browser UI hard-rule auditor for Chapter 1 Demo.
 * Checks:
 *  1. Zero forbidden legacy/lore-leak terms in DOM title, rendered text, and localStorage.
 *  2. Exact pixel-union UI coverage <= 35% of 1280x720 viewport on Gameplay & Creation screens.
 *  3. Max opaque panel height <= 70% of viewport height.
 *  4. Character-length hard limits:
 *     - main labels <= 6
 *     - tags <= 4
 *     - sublabels <= 8
 *     - expanded details / hints <= 25 (max 1 expanded detail visible at a time)
 *  5. Zero broken <img> elements (complete && naturalWidth > 0).
 */

export const FORBIDDEN_TERMS = ['模拟仙府', '修仙歌剧', '第49纪', '归墟', '轮回'];

export const UI_LIMITS = {
  maxCoverageRatio: 0.35,
  maxOpaquePanelHeightRatio: 0.70,
  maxMainLabelChars: 6,
  maxTagChars: 4,
  maxSublabelChars: 8,
  maxDetailChars: 25,
};

export async function auditPageUiRules(browser, contextName, options = {}) {
  const {
    checkCoverage = true,
    checkPanelHeight = true,
    checkCharLimits = true,
    allowPanelOpenCoverage = false,
  } = options;

  const report = await browser.evaluate(
    ({ forbidden, limits }) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const violations = [];

      // 1. Forbidden legacy & lore-leak scan across title, DOM text, and localStorage
      const fullText = [document.title || '', document.body?.innerText || ''].join('\n');
      for (const term of forbidden) {
        if (fullText.includes(term)) {
          violations.push({
            rule: 'forbidden-dom-text',
            term,
            sample: fullText.slice(Math.max(0, fullText.indexOf(term) - 12), fullText.indexOf(term) + 20),
          });
        }
      }

      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          const v = localStorage.getItem(k) || '';
          for (const term of forbidden) {
            if (k.includes(term) || v.includes(term)) {
              violations.push({
                rule: 'forbidden-localstorage',
                key: k,
                term,
              });
            }
          }
        }
      } catch {
        // localStorage disabled
      }

      // Helper: parse alpha from rgb/rgba string
      function parseAlpha(colorStr) {
        if (!colorStr || colorStr === 'transparent' || colorStr === 'none') return 0;
        const rgba = colorStr.match(/rgba?\(([^)]+)\)/);
        if (!rgba) return 1;
        const parts = rgba[1].split(/[,\s/]+/).filter(Boolean);
        if (parts.length >= 4) return parseFloat(parts[3]);
        return 1;
      }

      function isVisible(el) {
        if (!el || el.nodeType !== 1) return false;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) <= 0.01) {
          return false;
        }
        const r = el.getBoundingClientRect();
        return r.width > 0.5 && r.height > 0.5;
      }

      // Helper: estimate max opacity of gradient backgroundImage (e.g. .ui-lacquer linear-gradient)
      function parseBgImageMaxAlpha(bgImage) {
        if (!bgImage || bgImage === 'none') return 0;
        if (!/gradient\(/i.test(bgImage)) return 0;
        let maxA = 0;
        const rgbaMatches = bgImage.matchAll(/rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)/gi);
        for (const m of rgbaMatches) {
          const a = parseFloat(m[1]);
          if (Number.isFinite(a) && a > maxA) maxA = a;
        }
        // Solid rgb(...) or hex colors inside a gradient imply alpha = 1
        if (/\brgb\(/i.test(bgImage) || /#[0-9a-f]{3,8}\b/i.test(bgImage)) {
          maxA = Math.max(maxA, 1);
        }
        return maxA;
      }

      function hasPaintedBox(el) {
        const st = getComputedStyle(el);
        const bgAlpha = parseAlpha(st.backgroundColor);
        const hasBgImg = st.backgroundImage && st.backgroundImage !== 'none';
        const hasBorder =
          (parseFloat(st.borderTopWidth) > 0 && parseAlpha(st.borderTopColor) > 0) ||
          (parseFloat(st.borderBottomWidth) > 0 && parseAlpha(st.borderBottomColor) > 0) ||
          (parseFloat(st.borderLeftWidth) > 0 && parseAlpha(st.borderLeftColor) > 0) ||
          (parseFloat(st.borderRightWidth) > 0 && parseAlpha(st.borderRightColor) > 0);
        return bgAlpha > 0.02 || hasBgImg || hasBorder;
      }

      // 2. Exact pixel-union UI coverage & opaque panel height audit
      const uiRoot = document.querySelector('#ui-root');
      const coverageBoxes = [];
      let maxOpaquePanelHeight = 0;
      let tallestPanelInfo = null;

      // Full-screen artwork screen wrappers excluded from UI occlusion count
      // (their background IS the scene/artwork, not an overlay HUD panel)
      const FULLSCREEN_BACKDROP_IDS = new Set([
        'screen-menu',
        'screen-creation',
        'screen-epilogue',
        'ui-root',
        'hud-root',
      ]);

      function isFullscreenArtBackdrop(el, r) {
        const tid = el.getAttribute('data-testid') || '';
        if (FULLSCREEN_BACKDROP_IDS.has(tid)) return true;
        if (el.dataset?.uiLayer === 'backdrop' || el.dataset?.uiBackdrop === 'true') return true;
        if (
          (el.tagName === 'IMG' || el.tagName === 'CANVAS') &&
          r.width >= vw * 0.92 &&
          r.height >= vh * 0.92
        ) {
          return true;
        }
        // Full-viewport transparent click-catcher/scrim without opaque background?
        // Note: semi-transparent modal scrims SHOULD be caught if they cover the whole screen
        // unless explicitly part of a non-HUD full-screen art screen.
        if (
          r.width >= vw * 0.95 &&
          r.height >= vh * 0.95 &&
          el.closest('[data-testid="screen-menu"],[data-testid="screen-creation"],[data-testid="screen-epilogue"]')
        ) {
          const st = getComputedStyle(el);
          // Background image layer of creation/menu/epilogue is scene art, not HUD box
          if (st.backgroundImage && st.backgroundImage !== 'none' && !el.innerText.trim()) {
            return true;
          }
          if (parseAlpha(st.backgroundColor) <= 0.02) {
            return true;
          }
        }
        return false;
      }

      if (uiRoot) {
        const all = uiRoot.querySelectorAll('*');
        for (const el of all) {
          if (!isVisible(el)) continue;
          const r = el.getBoundingClientRect();
          if (isFullscreenArtBackdrop(el, r)) continue;

          // Ignore layout-only wrappers covering >90% viewport with zero paint
          const st = getComputedStyle(el);
          const bgAlpha = Math.max(parseAlpha(st.backgroundColor), parseBgImageMaxAlpha(st.backgroundImage));
          const painted = hasPaintedBox(el);

          if (r.width >= vw * 0.9 && r.height >= vh * 0.9 && !painted) {
            continue;
          }

          // Check opaque/semi-opaque panel height (for actual panels/cards/popovers, including gradient lacquer)
          const isPanelLike =
            bgAlpha >= 0.45 &&
            r.width >= 120 &&
            r.height >= 40 &&
            !(r.width >= vw * 0.95 && r.height >= vh * 0.95);
          if (isPanelLike && r.height > maxOpaquePanelHeight) {
            maxOpaquePanelHeight = r.height;
            tallestPanelInfo = {
              testId: el.getAttribute('data-testid') || el.className || el.tagName,
              height: Math.round(r.height),
              ratio: +(r.height / vh).toFixed(4),
            };
          }

          // Collect painted elements and direct leaf visual controls (buttons, inputs, imgs, svgs)
          const isLeafControl =
            el.tagName === 'BUTTON' ||
            el.tagName === 'INPUT' ||
            el.tagName === 'SELECT' ||
            el.tagName === 'SVG' ||
            (el.tagName === 'IMG' && !(r.width >= vw * 0.9 && r.height >= vh * 0.9));

          if (painted || isLeafControl) {
            // Skip full-screen dimmed modal backdrop if it's purely a transparent wrapper
            const x1 = Math.max(0, Math.floor(r.left));
            const y1 = Math.max(0, Math.floor(r.top));
            const x2 = Math.min(vw, Math.ceil(r.right));
            const y2 = Math.min(vh, Math.ceil(r.bottom));
            if (x2 > x1 && y2 > y1) {
              coverageBoxes.push([x1, y1, x2, y2, el.getAttribute('data-testid') || el.className || el.tagName]);
            }
          }
        }
      }

      // Compute exact pixel union area on vw x vh grid
      const mask = new Uint8Array(vw * vh);
      for (const [x1, y1, x2, y2] of coverageBoxes) {
        for (let y = y1; y < y2; y++) {
          mask.fill(1, y * vw + x1, y * vw + x2);
        }
      }
      let coveredPixels = 0;
      for (let i = 0; i < mask.length; i++) {
        if (mask[i]) coveredPixels++;
      }
      const coverageRatio = +(coveredPixels / (vw * vh)).toFixed(4);
      const maxOpaqueHeightRatio = +(maxOpaquePanelHeight / vh).toFixed(4);

      // 3. String length audit on visible tagged/known UI elements
      const charIssues = [];
      const charLen = (s) => Array.from(String(s || '').trim()).length;

      function inspectText(el, role, maxLen) {
        if (!isVisible(el)) return;
        const text = (el.textContent || '').trim();
        if (!text) return;
        const len = charLen(text);
        if (len > maxLen) {
          charIssues.push({
            role,
            testId: el.getAttribute('data-testid') || el.className || el.tagName,
            text,
            len,
            maxLen,
          });
        }
      }

      if (uiRoot) {
        // Explicit role hooks if provided by UI
        for (const el of uiRoot.querySelectorAll('[data-ui-role="label"]')) {
          inspectText(el, 'label', limits.maxMainLabelChars);
        }
        for (const el of uiRoot.querySelectorAll('[data-ui-role="tag"]')) {
          inspectText(el, 'tag', limits.maxTagChars);
        }
        for (const el of uiRoot.querySelectorAll('[data-ui-role="sublabel"]')) {
          inspectText(el, 'sublabel', limits.maxSublabelChars);
        }
        for (const el of uiRoot.querySelectorAll('[data-ui-role="detail"]')) {
          inspectText(el, 'detail', limits.maxDetailChars);
        }

        // Standard contract testids: dialog choices, menu entries, detail boxes
        for (const btn of uiRoot.querySelectorAll('[data-testid^="dialog-choice-"]')) {
          if (btn.getAttribute('data-testid') === 'dialog-choice-detail') continue;
          if (!isVisible(btn)) continue;
          const labelNode =
            btn.querySelector('[data-ui-role="label"], .choice-label, .label, strong') ||
            (btn.children.length === 0 ? btn : btn.children[0]);
          if (labelNode) inspectText(labelNode, 'choice-label', limits.maxMainLabelChars);
          const subNode = btn.querySelector('[data-ui-role="sublabel"], .choice-sublabel, .sublabel, small');
          if (subNode) inspectText(subNode, 'choice-sublabel', limits.maxSublabelChars);
          const tagNode = btn.querySelector('[data-ui-role="tag"], .choice-tag, .tag');
          if (tagNode) inspectText(tagNode, 'choice-tag', limits.maxTagChars);
        }

        for (const detailId of [
          'dialog-choice-detail',
          'folio-detail',
          'hud-notice',
          'worldmap-detail',
          'cultivation-detail',
          'shop-detail',
          'debate-cue',
          'forge-detail',
          'bounty-detail',
        ]) {
          const el = uiRoot.querySelector(`[data-testid="${detailId}"]`);
          if (el && isVisible(el)) {
            inspectText(el, detailId, limits.maxDetailChars);
          }
        }

        // Wave 3 regression guard: quest tracker subtitle must not overflow/ellipsize
        const trackerStep = uiRoot.querySelector('.ui-hud__tracker-step');
        if (trackerStep && isVisible(trackerStep)) {
          if (trackerStep.scrollWidth > trackerStep.clientWidth + 2) {
            charIssues.push({
              role: 'tracker-ellipsis-overflow',
              text: (trackerStep.textContent || '').trim(),
              scrollWidth: trackerStep.scrollWidth,
              clientWidth: trackerStep.clientWidth,
            });
          }
        }

        // Wave 4 regression guard: top-center combat/notice banners must never overlap
        const bannerIds = ['hud-enemy-bar', 'hud-combat-hint', 'hud-combo-callout', 'hud-notice'];
        const visibleBanners = bannerIds
          .map((id) => {
            const el = uiRoot.querySelector(`[data-testid="${id}"]`);
            if (!el || !isVisible(el)) return null;
            const r = el.getBoundingClientRect();
            return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
          })
          .filter(Boolean);
        for (let i = 0; i < visibleBanners.length; i++) {
          for (let j = i + 1; j < visibleBanners.length; j++) {
            const a = visibleBanners[i];
            const b = visibleBanners[j];
            const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (overlapX > 2 && overlapY > 2) {
              charIssues.push({
                role: 'banner-overlap',
                pair: [a.id, b.id],
                overlapPx: { x: Math.round(overlapX), y: Math.round(overlapY) },
              });
            }
          }
        }

        // Wave 5 regression guard: bottom hotbar (with Q companion slot) must stay single-line & in-bounds
        const hotbar = uiRoot.querySelector('.ui-hud__dock, .ui-hud__bar, [data-testid="hud-hotbar"]');
        if (hotbar && isVisible(hotbar)) {
          const hr = hotbar.getBoundingClientRect();
          if (hr.height > 84 || hr.left < 0 || hr.right > vw + 1) {
            charIssues.push({
              role: 'hotbar-wrap-or-overflow',
              rect: {
                left: Math.round(hr.left),
                right: Math.round(hr.right),
                width: Math.round(hr.width),
                height: Math.round(hr.height),
              },
              vw,
            });
          }
        }

        // Contract v2 compact HUD chips (clock <= 4, realm tag <= 6)
        const clockChip = uiRoot.querySelector('[data-testid="hud-clock-chip"]');
        if (clockChip && isVisible(clockChip)) {
          inspectText(clockChip, 'hud-clock-chip', limits.maxTagChars);
        }
        const realmChip = uiRoot.querySelector('[data-testid="hud-realm-chip"]');
        if (realmChip && isVisible(realmChip)) {
          inspectText(realmChip, 'hud-realm-chip', limits.maxMainLabelChars);
        }

        // Check max 1 expanded item/choice detail visible at a time
        // (ambient HUD slots — persistent quest tracker step, transient toast notice, and combat hint —
        // are still audited for <=25 chars above, but are distinct HUD regions rather than expanded list items)
        const HUD_AMBIENT_DETAIL_SEL =
          '[data-testid="hud-notice"], [data-testid="hud-combat-hint"], .ui-hud__tracker-step';
        const expandedDetails = [...uiRoot.querySelectorAll('[data-ui-role="detail"]')].filter(
          (el) =>
            isVisible(el) &&
            !el.matches(HUD_AMBIENT_DETAIL_SEL) &&
            (el.textContent || '').trim().length > 0,
        );
        if (expandedDetails.length > 1) {
          charIssues.push({
            role: 'multiple-expanded-details',
            count: expandedDetails.length,
            texts: expandedDetails.map((e) => (e.textContent || '').trim()),
          });
        }
      }

      // 4. Broken <img> check & literal "null"/"undefined" DOM text guard (#47-2)
      const brokenImages = [];
      for (const img of document.querySelectorAll('img')) {
        if (!isVisible(img)) continue;
        if (!img.complete || img.naturalWidth === 0) {
          brokenImages.push({
            src: (img.getAttribute('src') || '').slice(0, 80),
            testId: img.getAttribute('data-testid') || '',
          });
        }
      }

      if (uiRoot) {
        const walker = document.createTreeWalker(uiRoot, NodeFilter.SHOW_TEXT);
        let tNode;
        while ((tNode = walker.nextNode())) {
          const val = (tNode.nodeValue || '').trim();
          if (val === 'null' || val === 'undefined' || val === 'NaN') {
            const parent = tNode.parentElement;
            if (parent && isVisible(parent)) {
              charIssues.push({
                role: 'literal-null-text',
                testId: parent.getAttribute('data-testid') || parent.className || parent.tagName,
                text: val,
              });
            }
          }
        }
      }

      return {
        viewport: { vw, vh },
        coverageRatio,
        coveredPixels,
        boxCount: coverageBoxes.length,
        maxOpaqueHeightRatio,
        tallestPanelInfo,
        violations,
        charIssues,
        brokenImages,
      };
    },
    { forbidden: FORBIDDEN_TERMS, limits: UI_LIMITS },
  );

  const errors = [];

  for (const v of report.violations) {
    errors.push(`[${contextName}] Forbidden term violation: ${JSON.stringify(v)}`);
  }

  if (checkCoverage && !allowPanelOpenCoverage && report.coverageRatio > UI_LIMITS.maxCoverageRatio) {
    errors.push(
      `[${contextName}] UI coverage ${(report.coverageRatio * 100).toFixed(2)}% exceeds 35% hard limit (boxes=${report.boxCount})`,
    );
  }

  if (checkPanelHeight && report.maxOpaqueHeightRatio > UI_LIMITS.maxOpaquePanelHeightRatio) {
    errors.push(
      `[${contextName}] Opaque panel height ${(report.maxOpaqueHeightRatio * 100).toFixed(2)}% exceeds 70% hard limit (${JSON.stringify(report.tallestPanelInfo)})`,
    );
  }

  if (checkCharLimits && report.charIssues.length > 0) {
    for (const issue of report.charIssues) {
      errors.push(`[${contextName}] UI text rule violation: ${JSON.stringify(issue)}`);
    }
  }

  if (report.brokenImages.length > 0) {
    for (const img of report.brokenImages) {
      errors.push(`[${contextName}] Broken image rendered: ${JSON.stringify(img)}`);
    }
  }

  return {
    ok: errors.length === 0,
    contextName,
    report,
    errors,
  };
}
