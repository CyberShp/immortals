import './field.css';
import { getEffectiveQiCost } from '../core/aptitude.js';
import { formatClockLabel } from '../core/clock.js';
import { getRealmInfo } from '../core/cultivation.js';
import { getTrackerDisplay } from '../core/journal.js';
import { PAST } from '../core/gust.js';
import {
  HOTSPOT_DEFAULT_LABELS,
  PORTAL_DEFAULT_LABELS,
  SCENE_NAMES,
  clamp,
  createNpcPortrait,
  createSpriteIcon,
  el,
  formatDetail,
  formatShortLabel,
  getArtById,
  getCompanionMeta,
  getItemDef,
  getPortraitUrl,
} from './helpers.js';

function countBagItem(state, def) {
  const items = Array.isArray(state.inventory?.items) ? state.inventory.items : [];
  return items.reduce((sum, it) => (it.place === 'bag' && it.def === def ? sum + it.qty : sum), 0);
}

export function createHudView({ store, bridge }) {
  const local = {
    trackerCollapsed: false,
    lastAvatarUrl: '',
    lastSlotArtIds: ['__init__', '__init__', '__init__'],
    lastTalismanDef: '__init__',
    lastDialogSig: '',
    selectedChoiceIndex: 0,
    lastNoticeSeq: -1,
    noticeTimer: null,
    firstCastAt: null,
    lastDayTransSeq: -1,
    dayTransTimer: null,
    lastCalloutKey: '',
    calloutTimer: null,
    lastCutInSeq: -1,
    cutInTimer: null,
    promptNodes: new Map(),
    lastPromptKeys: '',
  };

  const root = el('section', {
    className: 'ui-hud',
    dataset: { testid: 'hud-root' },
    'aria-label': '场景界面',
    hidden: true,
  });

  // ── 1. Top-left Vitals + Avatar + Scene / Clock / Realm Chips ───────────
  const avatarWrap = el('div', { className: 'ui-hud__avatar' });
  const sceneChip = el('span', {
    className: 'ui-hud__scene-chip',
    dataset: { testid: 'hud-scene-chip', uiRole: 'tag' },
    text: '城中庭院',
  });
  const clockChip = el('span', {
    className: 'ui-hud__clock-chip',
    dataset: { testid: 'hud-clock-chip', uiRole: 'tag' },
    text: '初一·晨',
  });
  const realmChip = el('span', {
    className: 'ui-hud__realm-chip',
    dataset: { testid: 'hud-realm-chip', uiRole: 'tag' },
    text: '炼气一层',
  });
  const badgesWrap = el('div', { className: 'ui-hud__badges', hidden: true });

  const hpFill = el('div', { className: 'ui-bar__fill' });
  const hpText = el('span', { className: 'ui-bar__label', text: '气血 80/80' });
  const hpBar = el(
    'div',
    {
      className: 'ui-bar ui-bar--hp',
      dataset: { testid: 'hud-hp-bar' },
      role: 'progressbar',
      'aria-label': '气血',
      'aria-valuemin': '0',
      'aria-valuemax': '80',
      'aria-valuenow': '80',
    },
    [hpFill, hpText],
  );

  const qiFill = el('div', { className: 'ui-bar__fill' });
  const qiText = el('span', { className: 'ui-bar__label', text: '灵气 100/100' });
  const qiBar = el(
    'div',
    {
      className: 'ui-bar ui-bar--qi',
      dataset: { testid: 'hud-qi-bar' },
      role: 'progressbar',
      'aria-label': '灵气',
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-valuenow': '100',
    },
    [qiFill, qiText],
  );

  const vitals = el('div', { className: 'ui-lacquer ui-hud__vitals' }, [
    avatarWrap,
    el('div', { className: 'ui-hud__vitals-body' }, [
      el('div', { className: 'ui-hud__top-row' }, [
        sceneChip,
        el('span', { className: 'ui-hud__meta-chips' }, [clockChip, realmChip]),
      ]),
      hpBar,
      qiBar,
      badgesWrap,
    ]),
  ]);

  // ── 2. Top-center Enemy / Boss Combat Bar + Unified Non-Overlapping Banner Stack ──
  const enemyNameEl = el('span', { className: 'ui-hud__enemy-name', text: '银发老师' });
  const enemyWaveEl = el('span', {
    className: 'ui-tag ui-tag--jade',
    dataset: { testid: 'hud-combat-wave', uiRole: 'tag' },
    hidden: true,
  });
  const enemyPhaseEl = el('span', {
    className: 'ui-tag ui-tag--cinnabar',
    dataset: { testid: 'hud-enemy-phase', uiRole: 'tag' },
    hidden: true,
  });
  const enemyTagEl = el('span', { className: 'ui-tag ui-tag--cinnabar', hidden: true });
  const enemyHpFill = el('div', { className: 'ui-bar__fill' });
  const enemyHpText = el('span', { className: 'ui-bar__label', text: '140/140' });

  const enemyShieldFill = el('div', { className: 'ui-bar__fill' });
  const enemyShieldText = el('span', { className: 'ui-bar__label', text: '水盾 60/60' });
  const enemyShieldBar = el(
    'div',
    {
      className: 'ui-bar ui-bar--shield',
      dataset: { testid: 'hud-enemy-shield' },
      hidden: true,
    },
    [enemyShieldFill, enemyShieldText],
  );

  const enemyDebuffsEl = el('div', {
    className: 'ui-hud__debuffs',
    dataset: { testid: 'hud-enemy-debuffs' },
    hidden: true,
  });

  const enemyBar = el(
    'div',
    {
      className: 'ui-lacquer ui-hud__enemy-bar',
      dataset: { testid: 'hud-enemy-bar' },
      hidden: true,
    },
    [
      el('div', { className: 'ui-hud__enemy-head' }, [
        el('span', { className: 'ui-hud__meta-chips' }, [enemyNameEl, enemyWaveEl]),
        el('span', { className: 'ui-hud__meta-chips' }, [enemyPhaseEl, enemyTagEl]),
      ]),
      el('div', { className: 'ui-bar ui-bar--hp' }, [enemyHpFill, enemyHpText]),
      enemyShieldBar,
      enemyDebuffsEl,
    ],
  );

  const combatHint = el('div', {
    className: 'ui-hud__combat-hint',
    dataset: { testid: 'hud-combat-hint', uiRole: 'detail' },
    text: 'Shift踏影，1-3施术，4催符，Tab锁敌。',
    hidden: true,
  });

  const comboCallout = el('div', {
    className: 'ui-hud__combo-callout',
    dataset: { testid: 'hud-combo-callout' },
    role: 'status',
    'aria-live': 'polite',
    hidden: true,
  });

  const noticeEl = el('div', {
    className: 'ui-hud__notice',
    dataset: { testid: 'hud-notice', uiRole: 'detail' },
    role: 'status',
    'aria-live': 'polite',
    hidden: true,
  });

  const dayTransSeal = el('span', { className: 'ui-seal', text: '初二 · 晨' });
  const dayTransLine = el('span', { className: 'ui-hud__day-trans-line', text: '' });
  const dayTransitionEl = el(
    'div',
    {
      className: 'ui-lacquer ui-hud__day-transition',
      dataset: { testid: 'day-transition' },
      role: 'status',
      'aria-live': 'polite',
      hidden: true,
      onClick: () => {
        dismissDayTransition();
      },
    },
    [dayTransSeal, dayTransLine],
  );

  function dismissDayTransition() {
    if (local.dayTransTimer) {
      clearTimeout(local.dayTransTimer);
      local.dayTransTimer = null;
    }
    dayTransitionEl.hidden = true;
    if (store.getState()?.dayTransition) {
      store.dispatch({ type: 'DISMISS_DAY_TRANSITION' });
    }
  }

  const bannerStack = el('div', { className: 'ui-hud__banner-stack' }, [
    dayTransitionEl,
    combatHint,
    comboCallout,
    noticeEl,
  ]);

  const combatTop = el('div', { className: 'ui-hud__combat-top' }, [
    enemyBar,
    bannerStack,
  ]);

  // ── 3. Top-right Compact Single-Line Quest Tracker ──────────────────────
  const trackerTitle = el('span', {
    className: 'ui-hud__tracker-title',
    dataset: { uiRole: 'label' },
    text: '入门首课',
  });
  const trackerStep = el('span', {
    className: 'ui-hud__tracker-step',
    dataset: { uiRole: 'detail' },
    text: '前往庭院拜见银发老师。',
  });

  const trackerBtn = el(
    'button',
    {
      type: 'button',
      className: 'ui-lacquer ui-hud__tracker',
      dataset: { testid: 'hud-tracker' },
      'aria-label': '打开当前约定',
      onClick: () => {
        bridge?.playUiClick?.();
        store.dispatch({ type: 'OPEN_PANEL', panel: 'journal' });
      },
    },
    [
      el('span', { className: 'ui-hud__tracker-dot', 'aria-hidden': 'true' }),
      el('span', { className: 'ui-hud__tracker-text' }, [trackerTitle, trackerStep]),
    ],
  );

  const trackerToggle = el('button', {
    type: 'button',
    className: 'ui-btn ui-hud__tracker-toggle',
    dataset: { testid: 'hud-tracker-toggle', uiRole: 'label' },
    'aria-expanded': 'true',
    'aria-label': '收起或展开约定提示',
    text: '隐',
    onClick: () => {
      bridge?.playUiClick?.();
      local.trackerCollapsed = !local.trackerCollapsed;
      syncTracker(store.getState());
    },
  });

  const trackerWrap = el('div', { className: 'ui-hud__tracker-wrap' }, [
    trackerBtn,
    trackerToggle,
  ]);

  // ── 4. Bottom-center Combat 2.0 & Exploration Hotbar ────────────────────
  const artSlotRefs = [0, 1, 2].map((slotIdx) => {
    const iconHost = el('span', { className: 'ui-hud__cast-ring' });
    const sweep = el('span', { className: 'ui-hud__cast-sweep' });
    const cdText = el('span', { className: 'ui-hud__cast-cd', hidden: true });
    iconHost.append(sweep, cdText);

    const nameEl = el('span', {
      className: 'ui-hud__cast-name',
      dataset: { uiRole: 'label' },
      text: slotIdx === 0 ? '未习术' : '空槽',
    });
    const costEl = el('span', {
      className: 'ui-hud__cast-cost',
      dataset: { uiRole: 'sublabel' },
      text: slotIdx === 0 ? '待学' : '空',
    });
    const pips = [0, 1, 2].map(() => el('span', { className: 'ui-hud__pip' }));
    const pipRow = el('span', { className: 'ui-hud__art-pips', 'aria-hidden': 'true' }, pips);

    const btn = el(
      'button',
      {
        type: 'button',
        className: 'ui-hud__art-slot',
        dataset: { testid: `hud-art-slot-${slotIdx}`, active: String(slotIdx === 0) },
        disabled: true,
        onClick: () => {
          bridge?.playUiClick?.();
          const st = store.getState();
          if (st.combat?.active) {
            if (typeof bridge?.requestCast === 'function') {
              bridge.requestCast(undefined, undefined, slotIdx);
            } else {
              store.dispatch({ type: 'PLAYER_CAST', slotIndex: slotIdx });
            }
          } else {
            store.dispatch({ type: 'SET_ACTIVE_ART_SLOT', slotIndex: slotIdx });
          }
        },
      },
      [
        iconHost,
        el('span', { className: 'ui-hud__cast-meta' }, [nameEl, costEl, pipRow]),
        el('kbd', { className: 'ui-kbd', text: String(slotIdx + 1) }),
      ],
    );

    const host =
      slotIdx === 0
        ? el('span', { className: 'ui-hud__slot-wrap', dataset: { testid: 'hud-action-cast' } }, [btn])
        : btn;

    return { slotIdx, host, btn, iconHost, sweep, cdText, nameEl, costEl, pips };
  });

  // Slot 4 Talisman
  const talismanIconWrap = el('span', { className: 'ui-hud__cast-ring', style: { width: '22px', height: '22px' } });
  const talismanSweep = el('span', { className: 'ui-hud__cast-sweep' });
  talismanIconWrap.appendChild(talismanSweep);
  const talismanQtyEl = el('span', { className: 'ui-hud__mini-qty', text: '×0' });
  const talismanBtn = el(
    'button',
    {
      type: 'button',
      className: 'ui-hud__mini-slot',
      dataset: { testid: 'hud-talisman-slot' },
      disabled: true,
      title: '战斗四号符箓 (4)',
      onClick: () => {
        bridge?.playUiClick?.();
        if (typeof bridge?.requestTalisman === 'function') {
          bridge.requestTalisman();
        } else {
          store.dispatch({ type: 'USE_COMBAT_TALISMAN' });
        }
      },
    },
    [talismanIconWrap, talismanQtyEl, el('kbd', { className: 'ui-kbd', text: '4' })],
  );

  // Dash (Shift)
  const dashSweep = el('span', { className: 'ui-hud__cast-sweep' });
  const dashLabel = el('span', { dataset: { uiRole: 'label' }, text: '踏影' });
  const dashBtn = el(
    'button',
    {
      type: 'button',
      className: 'ui-hud__mini-slot',
      dataset: { testid: 'hud-dash-slot' },
      disabled: true,
      title: '踏影步闪避 (Shift)',
      onClick: () => {
        bridge?.playUiClick?.();
        if (typeof bridge?.requestDash === 'function') {
          bridge.requestDash();
        } else {
          store.dispatch({ type: 'PLAYER_DASH' });
        }
      },
    },
    [dashSweep, dashLabel, el('kbd', { className: 'ui-kbd', text: '⇧' })],
  );

  // Companion Assist (Q)
  const companionSweep = el('span', { className: 'ui-hud__cast-sweep' });
  const companionLabel = el('span', { dataset: { uiRole: 'label' }, text: '同道' });
  const companionCdEl = el('span', { className: 'ui-hud__mini-qty', hidden: true });
  const companionBtn = el(
    'button',
    {
      type: 'button',
      className: 'ui-hud__mini-slot ui-hud__companion-slot',
      dataset: { testid: 'hud-companion-slot', ready: 'false' },
      disabled: true,
      title: '同道助战 (Q)',
      onClick: () => {
        bridge?.playUiClick?.();
        if (typeof bridge?.requestCompanionAssist === 'function') {
          bridge.requestCompanionAssist();
        } else {
          store.dispatch({ type: 'TRIGGER_COMPANION_ASSIST' });
        }
      },
    },
    [companionSweep, companionLabel, companionCdEl, el('kbd', { className: 'ui-kbd', text: 'Q' })],
  );

  const lockTextEl = el('span', { dataset: { uiRole: 'label' }, text: '锁敌' });
  const lockBtn = el(
    'button',
    {
      type: 'button',
      className: 'ui-btn ui-hud__tool-btn',
      dataset: { testid: 'hud-lock-btn' },
      'aria-pressed': 'false',
      onClick: () => {
        bridge?.playUiClick?.();
        store.dispatch({ type: 'TOGGLE_LOCK' });
      },
    },
    [lockTextEl, el('kbd', { className: 'ui-kbd', text: 'Tab' })],
  );

  function togglePanel(panel) {
    bridge?.playUiClick?.();
    const cur = store.getState()?.openPanel;
    if (cur === panel) {
      store.dispatch({ type: 'CLOSE_PANEL' });
    } else {
      store.dispatch({ type: 'OPEN_PANEL', panel });
    }
  }

  const btnRegion = el(
    'button',
    {
      type: 'button', className: 'ui-btn ui-hud__tool-btn',
      dataset: { testid: 'hud-btn-region' }, onClick: () => bridge.openRegion(),
    },
    [el('span', { dataset: { uiRole: 'label' }, text: '全景' }), el('kbd', { className: 'ui-kbd', text: 'G' })],
  );
  const btnMap = el(
    'button',
    {
      type: 'button',
      className: 'ui-btn ui-hud__tool-btn',
      dataset: { testid: 'hud-btn-map' },
      onClick: () => togglePanel('worldmap'),
    },
    [el('span', { dataset: { uiRole: 'label' }, text: '舆图' }), el('kbd', { className: 'ui-kbd', text: 'M' })],
  );

  const btnCultivation = el(
    'button',
    {
      type: 'button',
      className: 'ui-btn ui-hud__tool-btn',
      dataset: { testid: 'hud-btn-cultivation' },
      onClick: () => togglePanel('cultivation'),
    },
    [el('span', { dataset: { uiRole: 'label' }, text: '修行' }), el('kbd', { className: 'ui-kbd', text: 'C' })],
  );

  const btnBag = el(
    'button',
    {
      type: 'button',
      className: 'ui-btn ui-hud__tool-btn',
      dataset: { testid: 'hud-btn-bag' },
      onClick: () => togglePanel('bag'),
    },
    [el('span', { dataset: { uiRole: 'label' }, text: '行囊' }), el('kbd', { className: 'ui-kbd', text: 'B' })],
  );

  const btnJournal = el(
    'button',
    {
      type: 'button',
      className: 'ui-btn ui-hud__tool-btn',
      dataset: { testid: 'hud-btn-journal' },
      onClick: () => togglePanel('journal'),
    },
    [el('span', { dataset: { uiRole: 'label' }, text: '行记' }), el('kbd', { className: 'ui-kbd', text: 'J' })],
  );

  const btnAptitude = el('button', {
    type: 'button',
    className: 'ui-btn ui-hud__tool-btn',
    dataset: { testid: 'hud-btn-aptitude', uiRole: 'label' },
    text: '资质',
    onClick: () => togglePanel('aptitude'),
  });

  const btnPause = el('button', {
    type: 'button',
    className: 'ui-btn ui-hud__tool-btn',
    dataset: { testid: 'hud-btn-pause', uiRole: 'label' },
    text: '暂歇',
    onClick: () => togglePanel('pause'),
  });

  const bookTitle = el('span', { className: 'ui-hud__book-title', dataset: { uiRole: 'label' } });
  const readBook = el('button', {
    type: 'button', className: 'ui-btn ui-btn--primary ui-hud__read',
    dataset: { testid: 'hud-learn-book' }, hidden: true,
    onClick: event => {
      const state = store.getState();
      const uid = state.story?.lesson?.bookUid;
      if (!uid || state.combat?.active || state.openPanel || state.activeDialog) return;
      event.currentTarget.blur();
      bridge.playUiClick?.();
      store.dispatch({ type: 'LEARN_BOOK', uid });
    },
  }, [createSpriteIcon(bridge, 'item', 'book', '书', 30), bookTitle, el('span', { text: '学习' })]);

  const hotbar = el('div', { className: 'ui-lacquer ui-hud__hotbar', dataset: { testid: 'hud-hotbar' } }, [
    readBook,
    artSlotRefs[0].host,
    artSlotRefs[1].host,
    artSlotRefs[2].host,
    talismanBtn,
    dashBtn,
    companionBtn,
    lockBtn,
    el('span', { className: 'ui-hud__divider', 'aria-hidden': 'true' }),
    btnRegion,
    btnMap,
    btnCultivation,
    btnBag,
    btnJournal,
    btnAptitude,
    btnPause,
  ]);

  // ── 6. World-Anchored Prompts Container ─────────────────────────────────
  const promptsLayer = el('div', { className: 'ui-prompts' });

  // ── 6.5 Companion Assist Battle Portrait Cut-In (`companion-cutin`) ─────
  const cutInEl = el('div', {
    className: 'ui-lacquer ui-hud__cutin',
    dataset: { testid: 'companion-cutin' },
    role: 'status',
    'aria-live': 'polite',
    hidden: true,
  });

  // ── 7. Bottom Dialogue & Choice Strip ───────────────────────────────────
  const dialogStrip = el('div', {
    className: 'ui-lacquer ui-dialog',
    dataset: { testid: 'dialog-strip' },
    role: 'dialog',
    'aria-label': '交谈选项',
    hidden: true,
  });

  root.append(promptsLayer, vitals, cutInEl, combatTop, trackerWrap, hotbar, dialogStrip);

  function syncAvatar(state) {
    const hero = state.hero;
    if (!hero) return;
    const robe = state.loadout?.robe || 'bamboo';
    const url = getPortraitUrl(bridge, hero.gender, robe);
    if (url === local.lastAvatarUrl && avatarWrap.childElementCount > 0) return;
    local.lastAvatarUrl = url;
    avatarWrap.dataset.gender = hero.gender;
    avatarWrap.dataset.robe = robe;
    avatarWrap.textContent = '';
    if (url) {
      const img = el('img', { src: url, alt: hero.name || '主角' });
      img.addEventListener('error', () => {
        avatarWrap.textContent = '';
        avatarWrap.appendChild(
          el('span', {
            className: 'ui-hud__avatar-glyph',
            text: (hero.name || '修').slice(0, 1),
          }),
        );
      });
      avatarWrap.appendChild(img);
    } else {
      avatarWrap.appendChild(
        el('span', {
          className: 'ui-hud__avatar-glyph',
          text: (hero.name || '修').slice(0, 1),
        }),
      );
    }
  }

  function syncTracker(state) {
    const display =
      typeof getTrackerDisplay === 'function'
        ? getTrackerDisplay(state.journal)
        : null;
    if (!display || state.openPanel || state.activeDialog || state.combat?.active) {
      trackerWrap.hidden = true;
      return;
    }
    trackerWrap.hidden = false;
    trackerTitle.textContent = formatShortLabel(display.title, 6);
    const lesson = state.story.lesson;
    let hint = display.nextStep;
    if (display.id === 'lesson-first' && state.story.scene === 'courtyard') {
      if (!lesson.chosenArtId) {
        const keepsake = !state.story.pastUsed && PAST[state.story.pastEvent]?.[1];
        hint = keepsake ? `可先${keepsake}，再找老师。` : '点老师走近，或靠近后按 E';
      } else if (!lesson.learnedArtId) {
        const book = state.inventory.items.find(item => item.uid === lesson.bookUid);
        hint = book?.place === 'case' ? '从家匣取回典籍' : '点「学习」，随后与老师切磋';
      }
    }
    if (display.id === 'south-outing' && state.story.scene === 'south-street') {
      const gust = state.story.gust;
      const unresolved = gust && gust.gate === 'open' && (
        ['open', 'burnt'].includes(gust.noodle) || ['open', 'spilled'].includes(gust.herb)
      );
      trackerTitle.textContent = unresolved ? '江风骤起' : '去渡口';
      hint = unresolved ? '可先救摊，也能径直去渡口。'
        : gust?.gate === 'open' ? '往南过哨，沿石阶去渡口。' : '沿石阶南下，去渡口寻船。';
    }
    if (state.story.scene === 'river-pier' && ['south-outing', 'river-departure'].includes(display.id)) {
      trackerTitle.textContent = '临江启程';
      const { gust, pier } = state.story;
      const friends = (gust?.noodle==='saved' || gust?.herb==='saved') && !pier.farewellsDone.includes('pier-group');
      hint = friends ? '可先向右话别，或走跳板。' :
        pier.boarded ? '沿跳板回到甲板。' : '点登船跳板，选个法子上船。';
    }
    if (state.story.scene === 'ferry-deck' && display.id === 'river-departure') {
      const { cave, ferry } = state.story;
      const cleared = cave?.cleared || ferry?.remnantDefeated;
      const hurt = state.hero.hp < state.loadout.maxHp;
      if (cleared) hint = '请右侧船主扬帆过江。';
      else if (ferry?.remnantDefeatCount) hint = hurt ? '找船主调息，再战江雾残煞。' : '找右侧船主，再战江雾残煞。';
      else hint = '找右侧船主，问清江雾。';
    }
    trackerStep.textContent = formatDetail(hint, 25);
    trackerBtn.hidden = local.trackerCollapsed;
    trackerToggle.setAttribute('aria-expanded', String(!local.trackerCollapsed));
    trackerToggle.textContent = local.trackerCollapsed ? '约' : '隐';
  }

  function syncCombatHotbar(state) {
    const combat = state.combat;
    const cult = state.cultivation || {};
    const equippedArts = Array.isArray(cult.equippedArts)
      ? cult.equippedArts
      : [state.story?.lesson?.learnedArtId || null, null, null];
    const activeSlot = combat?.active
      ? combat.player?.activeSlot ?? 0
      : cult.activeSlot ?? 0;
    const combatSlots = Array.isArray(combat?.player?.slots) ? combat.player.slots : null;
    const currentQi = combat?.active ? combat.player.qi : state.hero?.qi ?? 0;

    for (const ref of artSlotRefs) {
      const i = ref.slotIdx;
      const cSlot = combatSlots?.[i] || null;
      const artId =
        cSlot?.art?.id ||
        equippedArts[i] ||
        (i === 0 ? combat?.art?.id || state.story?.lesson?.learnedArtId || null : null);
      const art = artId ? getArtById(artId) || cSlot?.art || combat?.art : null;

      if (artId !== local.lastSlotArtIds[i]) {
        local.lastSlotArtIds[i] = artId;
        const oldIcon = ref.iconHost.querySelector('.ui-sprite-icon');
        if (oldIcon) oldIcon.remove();
        if (art) {
          const ico = createSpriteIcon(bridge, 'art', art.id, art.tag || art.name, 22);
          ref.iconHost.insertBefore(ico, ref.sweep);
        }
      }

      ref.btn.dataset.active = String(i === activeSlot);

      if (!art) {
        ref.btn.disabled = true;
        ref.btn.classList.toggle('ui-hud__art-slot--empty', i > 0);
        ref.nameEl.textContent = i === 0 ? '未习术' : '空槽';
        ref.costEl.textContent = i === 0 ? '待学' : '空';
        ref.sweep.style.setProperty('--cd-deg', '0deg');
        ref.cdText.hidden = true;
        ref.pips.forEach((p) => p.classList.remove('ui-hud__pip--on'));
        ref.host.hidden = true;
        continue;
      }

      ref.host.hidden = false;
      ref.btn.classList.remove('ui-hud__art-slot--empty');

      const effCost =
        typeof getEffectiveQiCost === 'function'
          ? getEffectiveQiCost(art, state.loadout, state.hero?.aptitude)
          : art.cost;

      const cooldown = combat?.active
        ? cSlot
          ? cSlot.cooldown || 0
          : i === 0
            ? combat.player.cooldown || 0
            : 0
        : 0;
      const maxCd = combat?.active
        ? cSlot
          ? cSlot.maxCooldown || art.cooldown || 1
          : combat.player.maxCooldown || art.cooldown || 1
        : art.cooldown || 1;
      const ratio = maxCd > 0 ? clamp(cooldown / maxCd, 0, 1) : 0;

      const masteryLv =
        cSlot?.masteryLevel ?? cult.artMastery?.[art.id]?.level ?? 1;

      ref.nameEl.textContent = formatShortLabel(art.name, 6);
      const cooling = cooldown > 0.05;
      const outOfQi = combat?.active && currentQi < effCost;
      ref.costEl.textContent = cooling ? '回气中' : outOfQi ? '气不足' : `${Math.round(effCost)}气`;
      ref.btn.classList.toggle('ui-hud__art-slot--cooling', cooling);
      if (cooling) ref.btn.style.setProperty('--recovered', (1 - ratio).toFixed(3));
      ref.sweep.style.setProperty('--cd-deg', `${Math.round(ratio * 360)}deg`);
      ref.pips.forEach((p, pi) => p.classList.toggle('ui-hud__pip--on', pi < masteryLv));

      if (cooling) {
        ref.cdText.hidden = false;
        ref.cdText.textContent = cooldown.toFixed(1);
      } else {
        ref.cdText.hidden = true;
      }

      if (combat?.active) {
        ref.btn.disabled = Boolean(combat.paused) || cooldown > 0 || currentQi < effCost;
      } else {
        ref.btn.disabled = false;
      }
    }

    // Slot 4 Talisman
    const talDef = cult.equippedTalisman || 'ward_talisman';
    const talQty = countBagItem(state, talDef);
    if (talDef !== local.lastTalismanDef) {
      local.lastTalismanDef = talDef;
      const oldIco = talismanIconWrap.querySelector('.ui-sprite-icon');
      if (oldIco) oldIco.remove();
      const def = getItemDef(talDef);
      talismanIconWrap.insertBefore(
        createSpriteIcon(bridge, 'item', talDef, def.name, 20),
        talismanSweep,
      );
    }
    talismanQtyEl.textContent = `×${talQty}`;
    const talCd = combat?.active ? combat.player?.talismanCooldown || 0 : 0;
    const talMaxCd = talDef === 'ward_talisman' ? 5 : 4;
    talismanSweep.style.setProperty(
      '--cd-deg',
      `${Math.round(clamp(talCd / talMaxCd, 0, 1) * 360)}deg`,
    );
    talismanBtn.disabled =
      !combat?.active || Boolean(combat.paused) || talQty <= 0 || talCd > 0;
    talismanBtn.hidden = !combat?.active || !talQty;

    // Dash (Shift)
    const dashCd = combat?.active ? combat.player?.dashCooldown || 0 : 0;
    dashSweep.style.setProperty('--cd-deg', `${Math.round(clamp(dashCd / 1.6, 0, 1) * 360)}deg`);
    dashBtn.dataset.cooldown = String(dashCd > 0.05);
    dashBtn.disabled = !combat?.active || Boolean(combat.paused) || dashCd > 0;

    // Companion Assist (Q)
    const activeCompId = combat?.player?.companionId || cult.activeCompanion || null;
    const compMeta = activeCompId ? getCompanionMeta(activeCompId, bridge) : null;
    const compCd = combat?.active ? combat.player?.companionCooldown || 0 : 0;
    const compMaxCd = combat?.active ? combat.player?.companionMaxCooldown || 14 : 14;
    companionLabel.textContent = compMeta
      ? formatShortLabel(compMeta.skillName || compMeta.name, 4)
      : '同道';
    companionSweep.style.setProperty(
      '--cd-deg',
      `${Math.round(clamp(compCd / Math.max(1, compMaxCd), 0, 1) * 360)}deg`,
    );
    if (compCd > 0.05) {
      companionCdEl.hidden = false;
      companionCdEl.textContent = `${Math.ceil(compCd)}s`;
    } else {
      companionCdEl.hidden = true;
    }
    const compReady = Boolean(combat?.active && !combat.paused && compMeta && compCd <= 0);
    companionBtn.dataset.ready = String(compReady);
    companionBtn.dataset.cooldown = String(compCd > 0.05);
    companionBtn.disabled = !compReady;
    companionBtn.title = compMeta
      ? `${compMeta.name}·${compMeta.skillName} (Q)`
      : '同道助战 (Q，行记人物志邀约)';
    dashBtn.hidden = lockBtn.hidden = !combat?.active;
    companionBtn.hidden = !combat?.active || !compMeta;
    btnRegion.hidden = btnMap.hidden = btnCultivation.hidden = btnAptitude.hidden = Boolean(combat?.active);
    const lesson = state.story.lesson;
    readBook.hidden = !lesson.bookUid || Boolean(lesson.learnedArtId) || Boolean(combat?.active)
      || !state.inventory.items.some(item => item.uid === lesson.bookUid && item.place === 'bag' && !item.read);
    if (!readBook.hidden) bookTitle.textContent = getArtById(lesson.chosenArtId)?.name || '入门典籍';
  }

  function syncCombatTop(state) {
    const combat = state.combat;
    const active = Boolean(combat?.active);
    enemyBar.hidden = !active;
    combatHint.hidden = !active || state.settings?.combatHints === false;

    if (!active || !combat.started) local.firstCastAt = null;
    if (!active) {
      enemyWaveEl.hidden = true;
      enemyDebuffsEl.hidden = true;
      comboCallout.hidden = true;
      cutInEl.hidden = true;
      return;
    }

    const enemy = combat.enemy || {};
    const maxHp = Math.max(1, enemy.maxHp || 1);
    const hp = clamp(enemy.hp ?? maxHp, 0, maxHp);
    enemyNameEl.textContent = formatShortLabel(combat.enemyName || '对手', 6);
    enemyHpFill.style.transform = `scaleX(${hp / maxHp})`;
    enemyHpText.textContent = `${Math.ceil(hp)}/${Math.round(maxHp)}`;

    // 3-Wave & 5-Wave Master Gauntlet badge (4 chars <= tag cap)
    if (
      (combat.mode === 'gauntlet' || combat.mode === 'master-gauntlet') &&
      combat.waveIndex &&
      combat.totalWaves
    ) {
      enemyWaveEl.hidden = false;
      enemyWaveEl.textContent = `${combat.waveIndex}/${combat.totalWaves}关`;
    } else {
      enemyWaveEl.hidden = true;
    }

    // Live enemy debuffs (Wave 3: entangled / soaked / scorched / sundered + counterStance)
    const debuffs = Array.isArray(enemy.debuffs)
      ? enemy.debuffs.filter((d) => d && (d.remaining === undefined || d.remaining > 0))
      : [];
    const debuffParts = [...debuffs];
    if (enemy.counterStance) {
      debuffParts.push({ id: 'counter', label: '反击势' });
    }
    const debuffSig = debuffParts.map((d) => `${d.id}:${d.label}`).join('|');
    if (enemyDebuffsEl.dataset.sig !== debuffSig) {
      enemyDebuffsEl.dataset.sig = debuffSig;
      enemyDebuffsEl.textContent = '';
      for (const d of debuffParts) {
        const tone =
          d.id === 'scorched' || d.id === 'counter'
            ? ' ui-tag--cinnabar'
            : d.id === 'entangled' || d.id === 'soaked'
              ? ' ui-tag--jade'
              : '';
        enemyDebuffsEl.appendChild(
          el('span', {
            className: `ui-tag${tone}`,
            dataset: { testid: `hud-debuff-${d.id}`, uiRole: 'tag' },
            text: formatShortLabel(d.label || d.id, 4),
          }),
        );
      }
      enemyDebuffsEl.hidden = debuffParts.length === 0;
    }

    // Live Perfect Dodge / Elemental Combo callout
    let calloutText = '';
    let calloutKey = '';
    if (combat.player?.perfectDodgeFlash > 0) {
      const pdQi = state.cultivation?.equippedHeartMethod === 'heart-calm' ? 25 : 15;
      calloutText = `极限踏影 · +${pdQi}气`;
      calloutKey = `pd:${Math.floor((combat.time || 0) * 2)}`;
    } else if (combat.lastCombo?.label && (combat.time || 0) - (combat.lastCombo.time || 0) <= 1.6) {
      const bonus = combat.lastCombo.bonusDamage ? ` +${Math.round(combat.lastCombo.bonusDamage)}` : '';
      calloutText = `${combat.lastCombo.label}${bonus}`;
      calloutKey = `cb:${combat.lastCombo.label}:${combat.lastCombo.time}`;
    } else if (
      state.notice?.text &&
      state.notice.seq !== local.lastNoticeSeq &&
      /(木生火|水引金|厚土承锋|水火激荡|极限踏影|破盾)/.test(state.notice.text)
    ) {
      calloutText = state.notice.text;
      calloutKey = `nt:${state.notice.seq}`;
    }
    if (calloutText && calloutKey !== local.lastCalloutKey) {
      local.lastCalloutKey = calloutKey;
      showComboCallout(calloutText);
    }

    // Defensive Companion Cut-In fallback when assist fires through store notice
    if (
      state.notice?.text &&
      state.notice.seq !== local.lastCutInSeq &&
      /施展「.+」助战/.test(state.notice.text)
    ) {
      local.lastCutInSeq = state.notice.seq;
      const cid = combat.player?.companionId || state.cultivation?.activeCompanion;
      if (cid) showCompanionCutIn(cid);
    }

    // Enemy / Boss phase badge
    const isBoss = combat.enemyId === 'tide-boss' || (enemy.phase && enemy.phase >= 2);
    if (isBoss) {
      enemyPhaseEl.hidden = false;
      enemyPhaseEl.textContent = enemy.phase >= 2 ? '二阶' : '一阶';
      enemyPhaseEl.className = enemy.phase >= 2 ? 'ui-tag ui-tag--cinnabar' : 'ui-tag ui-tag--jade';
    } else {
      enemyPhaseEl.hidden = true;
    }

    // Enemy Shield bar (Golem / Tide Boss Phase 1)
    const maxShield = enemy.maxShield || 0;
    const shield = clamp(enemy.shield || 0, 0, Math.max(1, maxShield));
    if (maxShield > 0 && shield > 0) {
      enemyShieldBar.hidden = false;
      enemyShieldFill.style.transform = `scaleX(${shield / maxShield})`;
      const sName =
        combat.enemyId === 'golem'
          ? '岩盾'
          : combat.enemyId === 'secret-guardian'
            ? '玄冰盾'
            : combat.enemyId === 'ferry-remnant'
              ? '雾盾'
              : '水盾';
      enemyShieldText.textContent = `${sName} ${Math.ceil(shield)}/${Math.round(maxShield)}`;
    } else {
      enemyShieldBar.hidden = true;
    }

    if (enemy.staggerTime > 0) {
      enemyTagEl.hidden = false;
      enemyTagEl.className = 'ui-tag ui-tag--jade';
      enemyTagEl.textContent = '迟滞';
    } else if (enemy.soakedTime > 0) {
      enemyTagEl.hidden = false;
      enemyTagEl.className = 'ui-tag ui-tag--jade';
      enemyTagEl.textContent = '浸润';
    } else if (enemy.enraged) {
      enemyTagEl.hidden = false;
      enemyTagEl.className = 'ui-tag ui-tag--cinnabar';
      enemyTagEl.textContent = '狂躁';
    } else if (combat.paused) {
      enemyTagEl.hidden = false;
      enemyTagEl.className = 'ui-tag';
      enemyTagEl.textContent = '暂歇';
    } else {
      enemyTagEl.hidden = true;
    }

    const warning = combat.mode === 'spar' && combat.telegraphs?.length > 0;
    combatHint.classList.toggle('ui-hud__combat-hint--danger', warning);
    if (combat.mode === 'spar') {
      const { player, time } = combat;
      const low = player.hp <= player.maxHp / 2;
      if (combat.started && local.firstCastAt === null) local.firstCastAt = time;
      let instruction;
      if (!combat.started) instruction = '按 1 出招，红线亮时用方向键侧闪。';
      else if (warning && low && !player.dashCooldown) instruction = '方向键 + Shift，闪出红线！';
      else if (warning) instruction = '红线亮了，往两边躲！';
      else if (low && !player.dashCooldown) instruction = '气血不多了，方向键 + Shift 闪避。';
      else if (time - local.firstCastAt < 2) instruction = '看到红线就往两边走。';
      else if (!combat.locked) instruction = '按 Tab 锁敌，移动中也能瞄准。';
      else instruction = '招式亮起，再按 1 出招。';
      if (combatHint.textContent !== instruction) combatHint.textContent = instruction;
    } else if (combat.enemyId === 'tide-boss' && enemy.phase >= 2) {
      combatHint.textContent = '踏影步入安全环，避外圈红浪！';
    } else if (shield > 0) {
      combatHint.textContent = '金系、御枪或按4引雷符可速破敌盾！';
    } else if (combat.player?.companionId || state.cultivation?.activeCompanion) {
      combatHint.textContent = 'Shift踏影，1-3术，4符，Q助战。';
    } else {
      combatHint.textContent = 'Shift踏影，1-3施术，4催符，Tab锁敌。';
    }
  }

  function syncDialog(state) {
    const dialog = state.activeDialog;
    const shouldShow =
      state.screen === 'play' &&
      Boolean(dialog) &&
      !state.openPanel &&
      !state.combat?.active;

    dialogStrip.hidden = !shouldShow;
    hotbar.hidden = shouldShow || Boolean(state.openPanel);

    if (!shouldShow) {
      local.lastDialogSig = '';
      return;
    }

    const choices = Array.isArray(dialog.choices) ? dialog.choices : [];
    const sig = JSON.stringify({
      id: dialog.hotspotId,
      speaker: dialog.speaker,
      title: dialog.title,
      tag: dialog.tag,
      line: dialog.line,
      portraitKey: dialog.portraitKey || '',
      affinityTag: dialog.affinityTag || '',
      shrineState: dialog.shrineState || null,
      openFolio: Boolean(dialog.openFolio),
      choices: choices.map((c) => [c.id, c.label, c.sublabel, c.tag, c.detail, c.disabled, c.disabledReason, c.done]),
    });

    if (sig === local.lastDialogSig) return;
    local.lastDialogSig = sig;
    local.selectedChoiceIndex = 0;

    dialogStrip.textContent = '';

    const headParts = [
      el('span', {
        className: 'ui-dialog__speaker',
        dataset: { testid: 'dialog-speaker', uiRole: 'label' },
        text: formatShortLabel(dialog.speaker || dialog.title || '交谈', 6),
      }),
      dialog.tag
        ? el('span', {
            className: 'ui-tag',
            dataset: { uiRole: 'tag' },
            text: formatShortLabel(dialog.tag, 4),
          })
        : null,
      dialog.affinityTag
        ? el('span', {
            className: 'ui-tag ui-tag--jade',
            dataset: { testid: 'dialog-affinity-tag', uiRole: 'tag' },
            text: formatShortLabel(dialog.affinityTag, 4),
          })
        : null,
    ];

    // Shrine 3-lantern status strip if present
    const shrineArr = Array.isArray(dialog.shrineState?.lanterns)
      ? dialog.shrineState.lanterns
      : Array.isArray(dialog.shrineState)
        ? dialog.shrineState
        : null;
    if (shrineArr && shrineArr.length >= 3) {
      const names = ['左', '中', '右'];
      headParts.push(
        el(
          'span',
          {
            className: 'ui-shrine-strip',
            dataset: { testid: 'shrine-lantern-status' },
          },
          names.map((nm, idx) => {
            const lit = Boolean(shrineArr[idx]);
            return el('span', {
              className: `ui-shrine-lamp${lit ? ' ui-shrine-lamp--lit' : ''}`,
              text: `${nm}${lit ? '亮' : '灭'}`,
            });
          }),
        ),
      );
    }

    headParts.push(
      el('button', {
        type: 'button',
        className: 'ui-close-btn ui-dialog__close',
        dataset: { testid: 'dialog-close', uiRole: 'label' },
        text: '收起',
        onClick: () => {
          bridge?.playUiClick?.();
          store.dispatch({ type: 'CLOSE_DIALOG' });
        },
      }),
    );

    const head = el('div', { className: 'ui-dialog__head' }, headParts);

    const line = el('p', {
      className: 'ui-dialog__line',
      dataset: { testid: 'dialog-line' },
      text: dialog.line || '',
    });

    const detailBar = el('div', {
      className: 'ui-dialog__detail',
      dataset: { testid: 'dialog-choice-detail', uiRole: 'detail' },
    });

    function detailForChoice(choice) {
      if (!choice) return '';
      if (choice.disabled && choice.disabledReason) {
        return formatDetail(choice.disabledReason, 25);
      }
      return formatDetail(choice.detail || '', 25);
    }

    const choiceButtons = [];
    const choicesWrap = el('div', { className: 'ui-dialog__choices' });

    function highlightChoice(idx) {
      local.selectedChoiceIndex = idx;
      choiceButtons.forEach((b, bi) => {
        b.dataset.selected = String(bi === idx);
      });
      const target = choices[idx];
      const text = detailForChoice(target);
      detailBar.textContent = text;
      detailBar.hidden = !text;
    }

    if (choices.length > 0) {
      choices.forEach((choice, idx) => {
        const btn = el(
          'button',
          {
            type: 'button',
            className: `ui-dialog__choice${choice.done ? ' ui-dialog__choice--done' : ''}`,
            dataset: {
              testid: `dialog-choice-${choice.id}`,
              selected: String(idx === 0),
            },
            disabled: Boolean(choice.disabled),
            onMouseenter: () => highlightChoice(idx),
            onFocus: () => highlightChoice(idx),
            onClick: () => {
              bridge?.playUiClick?.();
              if (choice.disabled) {
                highlightChoice(idx);
                return;
              }
              store.dispatch({
                type: 'CHOOSE_OPTION',
                hotspotId: dialog.hotspotId,
                choiceId: choice.id,
              });
            },
          },
          [
            idx < 4 ? el('kbd', { className: 'ui-kbd', text: String(idx + 1) }) : null,
            el('span', {
              className: 'ui-dialog__choice-label',
              dataset: { uiRole: 'label' },
              text: formatShortLabel(choice.label, 6),
            }),
            choice.sublabel
              ? el('span', {
                  className: 'ui-dialog__choice-sub',
                  dataset: { uiRole: 'sublabel' },
                  text: formatShortLabel(choice.sublabel, 8),
                })
              : null,
            choice.tag
              ? el('span', {
                  className: `ui-tag${choice.done ? ' ui-tag--jade' : ''}`,
                  dataset: { uiRole: 'tag' },
                  text: formatShortLabel(choice.tag, 4),
                })
              : null,
          ],
        );
        choiceButtons.push(btn);
        choicesWrap.appendChild(btn);
      });
      highlightChoice(0);
    } else if (dialog.openFolio) {
      const folioBtn = el('button', {
        type: 'button',
        className: 'ui-btn ui-btn--primary',
        dataset: { testid: 'dialog-choice-open-folio', uiRole: 'label' },
        text: '择术书册',
        onClick: () => {
          bridge?.playUiClick?.();
          store.dispatch({ type: 'OPEN_PANEL', panel: 'folio' });
        },
      });
      choicesWrap.appendChild(folioBtn);
      detailBar.textContent = '翻阅八门术法，择定一门领书。';
      detailBar.hidden = false;
    } else {
      detailBar.hidden = true;
    }

    const contentCol = el('div', { className: 'ui-dialog__content' }, [
      head,
      line,
      choicesWrap,
      detailBar,
    ]);

    if (dialog.portraitKey) {
      dialogStrip.appendChild(
        el('div', { className: 'ui-dialog__body-wrap' }, [
          createNpcPortrait(bridge, dialog.portraitKey, dialog.speaker || dialog.title),
          contentCol,
        ]),
      );
    } else {
      dialogStrip.appendChild(contentCol);
    }
  }

  function syncDayTransition(state) {
    const dt = state.dayTransition;
    if (!dt || state.screen !== 'play' || state.combat?.active) {
      dayTransitionEl.hidden = true;
      if (local.dayTransTimer) {
        clearTimeout(local.dayTransTimer);
        local.dayTransTimer = null;
      }
      if (!dt) local.lastDayTransSeq = -1;
      return;
    }
    const seq = dt.seq ?? `${dt.day || 0}:${dt.label || ''}`;
    if (seq === local.lastDayTransSeq) return;
    local.lastDayTransSeq = seq;
    dayTransSeal.textContent = formatShortLabel(dt.label || '破晓', 6);
    dayTransLine.textContent = formatDetail(dt.line || '晓色破雾，新日启程。', 25);
    dayTransitionEl.hidden = false;
    if (local.dayTransTimer) clearTimeout(local.dayTransTimer);
    local.dayTransTimer = setTimeout(() => {
      dismissDayTransition();
    }, 2200);
  }

  function syncNotice(state) {
    const notice = state.notice;
    if (!notice || !notice.text) {
      noticeEl.hidden = true;
      return;
    }
    if (notice.seq === local.lastNoticeSeq) return;
    local.lastNoticeSeq = notice.seq;
    // Let the combat hint teach the first cast as soon as the book opens.
    if (!combatHint.hidden && state.combat?.mode === 'spar' && !state.combat.started) {
      noticeEl.hidden = true;
      return;
    }
    noticeEl.textContent = formatDetail(notice.text, 25);
    noticeEl.dataset.tone = notice.tone || 'info';
    noticeEl.hidden = false;
    if (local.noticeTimer) clearTimeout(local.noticeTimer);
    local.noticeTimer = setTimeout(() => {
      noticeEl.hidden = true;
    }, 2800);
  }

  function syncPrompts(stateArg) {
    const state = stateArg || store.getState();
    const visible =
      state?.screen === 'play' &&
      !state.openPanel &&
      !state.activeDialog &&
      !state.combat?.active;

    promptsLayer.hidden = !visible;
    if (!visible) return;

    const hotspots = typeof bridge?.getHotspots === 'function' ? bridge.getHotspots() || [] : [];
    const visMap =
      typeof bridge?.getVisibleHotspots === 'function'
        ? bridge.getVisibleHotspots() || {}
        : {};
    const portals = typeof bridge?.getPortals === 'function' ? bridge.getPortals() || [] : [];

    const nearest = bridge.getNearestInteraction?.();
    const items = [];
    for (const h of hotspots) {
      if (!h || h.hidden) continue;
      const meta = visMap[h.id];
      if (meta && meta.visible === false) continue;
      items.push({
        key: `h:${h.id}`,
        kind: 'hotspot',
        id: h.id,
        label: formatShortLabel(meta?.label || h.label || HOTSPOT_DEFAULT_LABELS[h.id] || h.id, 6),
        indicator: meta?.indicator || h.indicator || null,
        x: h.x,
        y: h.y,
        clientX: h.clientX,
        clientY: h.clientY,
        near: nearest?.kind === 'hotspot' && nearest.id === h.id,
        allowed: true,
        offsetY: typeof h.promptOffsetY === 'number' ? Math.abs(h.promptOffsetY) : 92,
      });
    }
    for (const p of portals) {
      if (!p || p.hidden) continue;
      items.push({
        key: `p:${p.id}`,
        kind: 'portal',
        id: p.id,
        label: formatShortLabel(p.label || PORTAL_DEFAULT_LABELS[p.id] || p.id, 6),
        indicator: null,
        x: p.x,
        y: p.y,
        clientX: p.clientX,
        clientY: p.clientY,
        near: nearest?.kind === 'portal' && nearest.id === p.id,
        allowed: p.allowed !== false,
        offsetY: typeof p.promptOffsetY === 'number' ? Math.abs(p.promptOffsetY) : 56,
      });
    }

    const keysSig = items
      .map((it) => `${it.key}:${it.label}:${it.allowed}:${it.indicator || ''}`)
      .join('|');
    if (keysSig !== local.lastPromptKeys) {
      local.lastPromptKeys = keysSig;
      promptsLayer.textContent = '';
      local.promptNodes.clear();

      for (const it of items) {
        const btn = el(
          'button',
          {
            type: 'button',
            className: `ui-prompt${it.kind === 'portal' ? ' ui-prompt--portal' : ''}${it.allowed ? '' : ' ui-prompt--locked'}`,
            dataset: {
              testid:
                it.kind === 'portal'
                  ? `prompt-portal-${it.id}`
                  : `prompt-hotspot-${it.id}`,
            },
            'aria-label': it.label,
            // A stationary cursor can land on a different exit after a scene change.
            // Expand only when the player actually points at this marker.
            onPointermove: e => e.currentTarget.classList.add('ui-prompt--inspect'),
            onPointerleave: e => e.currentTarget.classList.remove('ui-prompt--inspect'),
            onClick: (event) => {
              // Mouse and keyboard travel to exactly the same point as clicking the actor.
              event.currentTarget.blur();
              bridge.requestInteraction(it.kind, it.id);
            },
          },
          [
            el('kbd', { className: 'ui-kbd', text: 'E' }),
            it.indicator
              ? el('span', {
                  className: `ui-prompt__ind ui-prompt__ind--${it.indicator}`,
                  'aria-hidden': 'true',
                })
              : null,
            el('span', { dataset: { uiRole: 'label' }, text: it.label }),
          ],
        );
        local.promptNodes.set(it.key, btn);
        promptsLayer.appendChild(btn);
      }
    }

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;

    for (const it of items) {
      const btn = local.promptNodes.get(it.key);
      if (!btn) continue;
      btn.classList.toggle('ui-prompt--near', it.near);
      const guide = (it.indicator === 'main' && it.id !== 'pier-outpost')
        || (it.id === 'to-south-street' && state.story.scene === 'courtyard' && it.allowed)
        || (it.id === 'farewell-guest' && it.indicator === 'side')
        || it.id === 'boarding-plank';
      btn.classList.toggle('ui-prompt--guide', guide);
      const pos =
        typeof bridge?.worldToClient === 'function' &&
        typeof it.x === 'number' &&
        typeof it.y === 'number'
          ? bridge.worldToClient(it.x, it.y - it.offsetY)
          : { x: it.clientX ?? it.x ?? 0, y: (it.clientY ?? it.y ?? 0) - it.offsetY };
      // The north door is also the street entrance. Leave the player and the notice clear.
      const north = it.id === 'to-courtyard' && state.story.scene === 'south-street';
      const px = clamp(Math.round(pos.x) - (north ? Math.max(94, Math.min(vw / 10, 146)) : 0), 70, vw - 70);
      const py = clamp(Math.round(pos.y), north ? (vh < 560 ? 105 : 88) : 68, vh - 84);
      btn.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%)`;
    }
  }

  function update(state) {
    const visible = state.screen === 'play';
    root.hidden = !visible;
    if (!visible) {
      promptsLayer.hidden = true;
      dialogStrip.hidden = true;
      return;
    }

    // Scene, Clock & Realm chips
    const sceneId = state.story?.scene || 'courtyard';
    if (root.dataset.scene !== sceneId) root.dataset.scene = sceneId;
    sceneChip.textContent = SCENE_NAMES[sceneId] || '城中庭院';
    clockChip.textContent = formatClockLabel(state.clock);
    realmChip.textContent = getRealmInfo(state.cultivation?.realm || 1).name;

    // Hero HP & Qi
    const combat = state.combat;
    root.dataset.combat = String(Boolean(combat?.active));
    root.dataset.busy = String(Boolean(state.openPanel || state.activeDialog));
    root.dataset.panel = state.openPanel || '';
    if (root.inert !== Boolean(state.openPanel)) root.inert = Boolean(state.openPanel);
    const maxHp = Math.max(
      1,
      combat?.active ? combat.player.maxHp : state.loadout?.maxHp || 80,
    );
    const hp = clamp(
      combat?.active ? combat.player.hp : state.hero?.hp ?? maxHp,
      0,
      maxHp,
    );
    const maxQi = Math.max(
      1,
      combat?.active ? combat.player.maxQi : state.loadout?.maxQi || 100,
    );
    const qi = clamp(
      combat?.active ? combat.player.qi : state.hero?.qi ?? maxQi,
      0,
      maxQi,
    );

    hpFill.style.transform = `scaleX(${hp / maxHp})`;
    hpText.textContent = `气血 ${Math.ceil(hp)}/${Math.round(maxHp)}`;
    hpBar.setAttribute('aria-valuemax', String(Math.round(maxHp)));
    hpBar.setAttribute('aria-valuenow', String(Math.ceil(hp)));

    qiFill.style.transform = `scaleX(${qi / maxQi})`;
    qiText.textContent = `灵气 ${Math.floor(qi)}/${Math.round(maxQi)}`;
    qiBar.setAttribute('aria-valuemax', String(Math.round(maxQi)));
    qiBar.setAttribute('aria-valuenow', String(Math.floor(qi)));

    // Compact ward/shield badges
    const wardOn = combat?.active ? combat.player.wardActive : Boolean(state.loadout?.ward);
    const earthOn = combat?.active && (combat.player.earthShield || 0) > 0;
    const talShieldOn = combat?.active && (combat.player.talismanShield || 0) > 0;
    const badgeSig = `${wardOn ? 1 : 0}${earthOn ? 1 : 0}${talShieldOn ? 1 : 0}`;
    if (badgesWrap.dataset.sig !== badgeSig) {
      badgesWrap.dataset.sig = badgeSig;
      badgesWrap.textContent = '';
      if (wardOn) {
        badgesWrap.appendChild(
          el('span', { className: 'ui-tag', dataset: { uiRole: 'tag' }, text: '护心' }),
        );
      }
      if (earthOn) {
        badgesWrap.appendChild(
          el('span', { className: 'ui-tag ui-tag--jade', dataset: { uiRole: 'tag' }, text: '石盾' }),
        );
      }
      if (talShieldOn) {
        badgesWrap.appendChild(
          el('span', { className: 'ui-tag ui-tag--jade', dataset: { uiRole: 'tag' }, text: '符盾' }),
        );
      }
      badgesWrap.hidden = badgesWrap.childElementCount === 0;
    }

    // Lock-on button
    const locked = Boolean(combat?.active && combat.locked);
    lockBtn.setAttribute('aria-pressed', String(locked));
    lockBtn.disabled = !combat?.active;
    lockTextEl.textContent = locked ? '已锁' : '锁敌';

    // Active panel highlight on hotbar buttons
    btnMap.setAttribute('aria-pressed', String(state.openPanel === 'worldmap'));
    btnCultivation.setAttribute('aria-pressed', String(state.openPanel === 'cultivation'));
    btnBag.setAttribute('aria-pressed', String(state.openPanel === 'bag'));
    btnJournal.setAttribute('aria-pressed', String(state.openPanel === 'journal'));
    btnAptitude.setAttribute('aria-pressed', String(state.openPanel === 'aptitude'));
    btnPause.setAttribute('aria-pressed', String(state.openPanel === 'pause'));

    syncAvatar(state);
    syncTracker(state);
    syncCombatHotbar(state);
    syncCombatTop(state);
    syncDialog(state);
    syncDayTransition(state);
    syncNotice(state);
    syncPrompts(state);
  }

  function showComboCallout(text) {
    if (!text) return;
    comboCallout.textContent = formatShortLabel(text, 14);
    comboCallout.hidden = false;
    if (local.calloutTimer) clearTimeout(local.calloutTimer);
    local.calloutTimer = setTimeout(() => {
      comboCallout.hidden = true;
    }, 1500);
  }

  function showCompanionCutIn(companionOrId) {
    const raw =
      typeof companionOrId === 'string'
        ? getCompanionMeta(companionOrId, bridge)
        : companionOrId && typeof companionOrId === 'object'
          ? {
              ...(getCompanionMeta(companionOrId.id || companionOrId.companionId, bridge) || {}),
              ...companionOrId,
            }
          : null;
    if (!raw) return;

    const portraitKey = raw.npcId || raw.portraitKey || raw.id || 'rivalNpc';
    const name = formatShortLabel(raw.name || '同道', 6);
    const skill = formatShortLabel(raw.skillName || raw.skill || '同道助战', 6);
    const tag = formatShortLabel(raw.tag || '助战', 4);

    cutInEl.textContent = '';
    const portrait = createNpcPortrait(bridge, portraitKey, name);
    portrait.classList.add('ui-hud__cutin-portrait');
    cutInEl.append(
      portrait,
      el('div', { className: 'ui-hud__cutin-meta' }, [
        el('div', { className: 'ui-hud__cutin-top' }, [
          el('span', { className: 'ui-hud__cutin-name', text: name }),
          el('span', {
            className: 'ui-tag ui-tag--jade',
            dataset: { uiRole: 'tag' },
            text: tag,
          }),
        ]),
        el('span', {
          className: 'ui-hud__cutin-skill',
          dataset: { uiRole: 'label' },
          text: skill,
        }),
      ]),
    );
    cutInEl.hidden = false;
    if (local.cutInTimer) clearTimeout(local.cutInTimer);
    local.cutInTimer = setTimeout(() => {
      cutInEl.hidden = true;
    }, 950);
  }

  function handleKeyDown(e) {
    const state = store.getState();
    if (
      state?.screen === 'play' &&
      state.dayTransition &&
      !state.openPanel &&
      !state.combat?.active &&
      (e.key === ' ' || e.key === 'Escape')
    ) {
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        dismissDayTransition();
        if (e.key === ' ') {
          e.preventDefault();
          return true;
        }
      }
    }
    if (
      state?.screen !== 'play' ||
      !state.activeDialog ||
      state.openPanel ||
      state.combat?.active
    ) {
      return false;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false;
    const idx = ['1', '2', '3', '4'].indexOf(e.key);
    if (idx < 0) return false;
    const choices = Array.isArray(state.activeDialog.choices)
      ? state.activeDialog.choices
      : [];
    const picked = choices[idx];
    if (!picked || picked.disabled) return false;
    e.preventDefault();
    bridge?.playUiClick?.();
    store.dispatch({
      type: 'CHOOSE_OPTION',
      hotspotId: state.activeDialog.hotspotId,
      choiceId: picked.id,
    });
    return true;
  }

  function destroy() {
    if (local.noticeTimer) clearTimeout(local.noticeTimer);
    if (local.dayTransTimer) clearTimeout(local.dayTransTimer);
    if (local.calloutTimer) clearTimeout(local.calloutTimer);
    if (local.cutInTimer) clearTimeout(local.cutInTimer);
  }

  return {
    root,
    update,
    syncPrompts,
    showComboCallout,
    showCompanionCutIn,
    handleKeyDown,
    destroy,
  };
}
