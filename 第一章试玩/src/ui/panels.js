import { getArtAffinity, getEffectiveQiCost } from '../core/aptitude.js';
import { formatClockLabel } from '../core/clock.js';
import { canAttemptBreakthrough } from '../core/cultivation.js';
import { getShopCatalog, getTemperSpec } from '../core/crafting.js';
import { matchesBagFilter as coreMatchesBagFilter } from '../core/inventory.js';
import {
  ART_LIST,
  SCENE_NAMES,
  createNpcPortrait,
  createSpriteIcon,
  el,
  formatDetail,
  formatShortLabel,
  formatTimestamp,
  getArtById,
  getCompanionMeta,
  getCompanionsList,
  getItemDef,
  getPortraitUrl,
  getSealsList,
  renderAptitudeMatrix,
  resolveManifestPath,
} from './helpers.js';
import { createWorldMapView } from './worldmap.js';
import { createCultivationView } from './cultivation.js';

const BAG_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'book', label: '典籍' },
  { id: 'pill', label: '丹药' },
  { id: 'material', label: '材料' },
];

const SHOP_NAMES = Object.freeze({
  'herbalist-shop': '百草药铺',
  'alchemist-shop': '坊市丹摊',
  'talisman-shop': '符箓画摊',
  'night-market': '深夜旧书摊',
});

function matchesBagFilter(item, filter) {
  if (typeof coreMatchesBagFilter === 'function') {
    return coreMatchesBagFilter(item.def, filter);
  }
  if (filter === 'all') return true;
  const def = getItemDef(item.def);
  if (filter === 'book') return def.category === '典籍' || item.def.startsWith('text.');
  if (filter === 'pill') return def.category === '丹药' || def.category === '符箓';
  if (filter === 'material') return def.category === '材料';
  return true;
}

function countBagStones(state) {
  const items = Array.isArray(state.inventory?.items) ? state.inventory.items : [];
  return items.reduce((sum, it) => (it.place === 'bag' && it.def === 'stone' ? sum + it.qty : sum), 0);
}

const ZITHER_NOTE_NAMES = Object.freeze(['宫', '商', '角', '徵', '羽']);
const ZITHER_STRING_SUBS = Object.freeze(['一弦·宫', '二弦·商', '三弦·角', '四弦·徵', '五弦·羽']);

function buildForgeStatDiffRows(item, def, lv, maxed) {
  const nextLv = maxed ? lv : Math.min(2, lv + 1);
  const rows = [];
  if (def.equip === 'robe') {
    const baseHp = 80 + (def.hpBonus || 0);
    const curHp = baseHp + (lv >= 2 ? 32 : lv === 1 ? 15 : 0);
    const nxtHp = baseHp + (nextLv >= 2 ? 32 : nextLv === 1 ? 15 : 0);
    rows.push({
      label: '气血',
      before: `${curHp}`,
      after: maxed ? null : `${nxtHp}`,
      delta: maxed ? '' : `+${nxtHp - curHp}`,
    });

    const baseSpd = def.speedPct || 0;
    const curSpd = baseSpd + (lv >= 2 ? 10 : lv === 1 ? 5 : 0);
    const nxtSpd = baseSpd + (nextLv >= 2 ? 10 : nextLv === 1 ? 5 : 0);
    rows.push({
      label: '移速',
      before: `+${curSpd}%`,
      after: maxed ? null : `+${nxtSpd}%`,
      delta: maxed ? '' : `+${nxtSpd - curSpd}%`,
    });

    if (def.damageReduction > 0) {
      rows.push({
        label: '减伤',
        before: `${Math.round(def.damageReduction * 100)}%`,
        after: null,
        delta: '',
      });
    }
  } else if (def.equip === 'heart') {
    const baseDisc = def.discount || 0;
    const curDisc = baseDisc + lv;
    const nxtDisc = baseDisc + nextLv;
    rows.push({
      label: '省气',
      before: `${curDisc}点`,
      after: maxed ? null : `${nxtDisc}点`,
      delta: maxed ? '' : `+${nxtDisc - curDisc}`,
    });

    if (item.def === 'charm') {
      const curHp = lv >= 2 ? 24 : lv === 1 ? 12 : 0;
      const nxtHp = nextLv >= 2 ? 24 : nextLv === 1 ? 12 : 0;
      rows.push({
        label: '气血',
        before: `+${curHp}`,
        after: maxed ? null : `+${nxtHp}`,
        delta: maxed ? '' : `+${nxtHp - curHp}`,
      });
    }

    if (nextLv >= 2) {
      const curDmg = lv >= 2 ? 6 : 0;
      const nxtDmg = 6;
      rows.push({
        label: '术伤',
        before: `+${curDmg}%`,
        after: maxed ? null : `+${nxtDmg}%`,
        delta: maxed ? '' : `+6%`,
      });
    }

    if (def.dashCdrPct > 0) {
      rows.push({
        label: '踏影',
        before: `-${def.dashCdrPct}%冷`,
        after: null,
        delta: '',
      });
    }
  }
  return rows;
}

export function createPanelsView({ store, bridge }) {
  const worldmapView = createWorldMapView({ store, bridge });
  const cultivationView = createCultivationView({ store, bridge });

  const local = {
    lastOpenPanel: null,
    lastSig: '',
    practice: null,
    // Folio state (MUST reset to null every time folio opens!)
    folioArtId: null,
    // Bag state
    bagFilter: 'all',
    bagSelectedUid: null,
    bagSelectedSlot: null, // 'robe' | 'heart' | null
    bagJumpDef: null,
    // Journal state
    journalTab: 'agreements', // 'agreements' | 'records' | 'codex'
    journalSelectedId: null,
    // Shop state
    shopSelectedId: null,
    // Forge state
    forgeSelectedUid: null,
    // Bounty state
    bountySelectedId: null,
    // Aptitude state
    aptShelf: '灵根',
    aptIndex: 0,
  };

  const layer = el('div', {
    className: 'ui-panel-layer',
    dataset: { uiBackdrop: 'true' },
    hidden: true,
    onClick: (e) => {
      if (e.target === layer) {
        closePanel();
      }
    },
  });

  function closePanel() {
    bridge?.playUiClick?.();
    cultivationView.onCloseCleanup();
    const cur = store.getState()?.openPanel;
    if (cur === 'debate') {
      store.dispatch({ type: 'CLOSE_DEBATE' });
    } else if (cur === 'zither') {
      store.dispatch({ type: 'CLOSE_ZITHER' });
    } else {
      store.dispatch({ type: 'CLOSE_PANEL' });
    }
  }

  function forceRerender() {
    local.lastSig = '';
    update(store.getState());
  }

  // ── 1. Eight-Art Folio (`panel-folio`) ──────────────────────────────────
  function renderFolio(state) {
    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-folio',
      dataset: { testid: 'panel-folio' },
      role: 'dialog',
      'aria-label': '八门择术书册',
    });

    const head = el('div', { className: 'ui-panel__head' }, [
      el('h2', { className: 'ui-panel__title', text: '八门择术' }),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        dataset: { testid: 'folio-close', uiRole: 'label' },
        text: '收起',
        onClick: closePanel,
      }),
    ]);

    const weaponArts = ART_LIST.filter((a) => ['sword', 'spear', 'saber'].includes(a.id));
    const elemArts = ART_LIST.filter((a) => !['sword', 'spear', 'saber'].includes(a.id));

    function makeArtButton(art) {
      const affinity =
        typeof getArtAffinity === 'function'
          ? getArtAffinity(art.id, state.hero?.aptitude)
          : null;
      const resonant = Boolean(affinity?.rootDiscount > 0);
      const selected = local.folioArtId === art.id;
      return el(
        'button',
        {
          type: 'button',
          className: 'ui-folio__art-btn',
          dataset: {
            testid: `folio-art-${art.id}`,
            resonant: String(resonant),
          },
          'aria-pressed': String(selected),
          onClick: () => {
            bridge?.playUiClick?.();
            local.folioArtId = art.id;
            forceRerender();
          },
        },
        [
          createSpriteIcon(bridge, 'art', art.id, art.tag || art.name, 30),
          el('span', { className: 'ui-folio__art-text' }, [
            el('span', {
              className: 'ui-folio__art-name',
              dataset: { uiRole: 'label' },
              text: formatShortLabel(art.name, 6),
            }),
            el('span', {
              className: 'ui-folio__art-tag',
              dataset: { uiRole: 'tag' },
              text: resonant ? `${art.tag}·契合` : art.tag,
            }),
          ]),
        ],
      );
    }

    const indexCol = el('div', { className: 'ui-folio__index' }, [
      el('span', { className: 'ui-folio__group-label', text: '兵刃三门' }),
      el('div', { className: 'ui-folio__grid' }, weaponArts.map(makeArtButton)),
      el('span', { className: 'ui-folio__group-label', text: '五行五诀' }),
      el('div', { className: 'ui-folio__grid' }, elemArts.map(makeArtButton)),
    ]);

    const selectedArt = local.folioArtId ? getArtById(local.folioArtId) : null;
    const alreadyChosen = Boolean(state.story?.lesson?.chosenArtId);
    const leaf = el('div', { className: 'ui-folio__leaf' });
    const texture = resolveManifestPath(bridge, 'assets/ui/folio.webp');
    panel.style.setProperty('--folio', 'url("' + texture + '")');

    if (!selectedArt) {
      leaf.append(
        el('div', { className: 'ui-folio__empty' }, [
          el('span', { className: 'ui-seal', text: '择术' }),
          el('p', {
            className: 'ui-folio__detail',
            dataset: { testid: 'folio-detail', uiRole: 'detail' },
            text: '挑一门入手，先看看它的招式。',
          }),
          el('span', {
            dataset: { testid: 'folio-cost' },
            style: { fontSize: '12px', color: 'var(--xuan-muted)' },
            text: '尚未择定',
          }),
        ]),
        el('div', { className: 'ui-folio__footer' }, [
          el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--primary',
            dataset: { testid: 'folio-confirm', uiRole: 'label' },
            disabled: true,
            text: '确认接取',
          }),
        ]),
      );
    } else {
      const affinity =
        typeof getArtAffinity === 'function'
          ? getArtAffinity(selectedArt.id, state.hero?.aptitude)
          : { matchedRoot: null, rootDiscount: 0, tip: '' };
      const effCost =
        typeof getEffectiveQiCost === 'function'
          ? getEffectiveQiCost(selectedArt, state.loadout, state.hero?.aptitude)
          : selectedArt.cost;

      const costNote =
        effCost < selectedArt.cost
          ? `${effCost}气·原${selectedArt.cost}`
          : `${effCost}气`;

      const affinityTip =
        affinity?.tip ||
        (affinity?.rootDiscount > 0
          ? `${affinity.matchedRoot}灵根契合，施术省二气。`
          : state.loadout?.discount > 0
            ? `佩饰相助，施术省${state.loadout.discount}气。`
            : '灵气运转平稳。');

      leaf.append(
        el('div', { className: 'ui-folio__leaf-head' }, [
          el('h3', { className: 'ui-folio__leaf-title', text: selectedArt.name }),
          el('span', { className: 'ui-seal', text: `${selectedArt.tag}门` }),
        ]),
        el('div', { className: 'ui-folio__leaf-showcase' }, [
          createSpriteIcon(bridge, 'art', selectedArt.id, selectedArt.tag, 52),
          el('p', {
            className: 'ui-folio__detail',
            dataset: { testid: 'folio-detail', uiRole: 'detail' },
            text: formatDetail(selectedArt.desc, 25),
          }),
        ]),
        el('div', { className: 'ui-folio__stats' }, [
          el('div', { className: 'ui-folio__stat' }, [
            el('span', { className: 'ui-folio__stat-k', text: '实耗灵气' }),
            el('span', {
              className: 'ui-folio__stat-v',
              dataset: { testid: 'folio-cost' },
              text: costNote,
            }),
          ]),
          el('div', { className: 'ui-folio__stat' }, [
            el('span', { className: 'ui-folio__stat-k', text: '回气间隔' }),
            el('span', {
              className: 'ui-folio__stat-v',
              text: `${selectedArt.cooldown}秒`,
            }),
          ]),
          el('div', { className: 'ui-folio__stat' }, [
            el('span', { className: 'ui-folio__stat-k', text: '术法威力' }),
            el('span', {
              className: 'ui-folio__stat-v',
              text: `${selectedArt.damage}`,
            }),
          ]),
        ]),
        el('div', { className: 'ui-folio__affinity', text: formatDetail(affinityTip, 25) }),
        el('div', { className: 'ui-folio__footer' }, [
          el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--primary',
            dataset: { testid: 'folio-confirm', uiRole: 'label' },
            disabled: alreadyChosen,
            text: alreadyChosen ? '已接典籍' : '确认接取',
            onClick: () => {
              bridge?.playUiClick?.();
              store.dispatch({ type: 'CONFIRM_ART', artId: selectedArt.id });
              local.folioArtId = null;
            },
          }),
        ]),
      );
    }

    panel.append(head, el('div', { className: 'ui-folio__body' }, [indexCol, leaf]));
    return panel;
  }

  // ── 2. Bag, Equipment & Family Chest (`panel-bag`) ──────────────────────
  function renderBag(state) {
    const inCombat = Boolean(state.combat?.active);
    const inCourtyard = state.story?.scene === 'courtyard';
    const canAccessCase = inCourtyard && !inCombat;
    const bagTab = state.bagTab === 'case' && canAccessCase ? 'case' : 'bag';

    const items = Array.isArray(state.inventory?.items)
      ? state.inventory.items
      : Array.isArray(state.inventory)
        ? state.inventory
        : [];

    const wornRobe = items.find(
      (it) => it.place === 'worn' && getItemDef(it.def).equip === 'robe',
    );
    const wornHeart = items.find(
      (it) => it.place === 'worn' && getItemDef(it.def).equip === 'heart',
    );

    const containerItems = items.filter(
      (it) => it.place === bagTab && it.qty > 0 && matchesBagFilter(it, local.bagFilter),
    );

    if (local.bagJumpDef) {
      const found = containerItems.find((it) => it.def === local.bagJumpDef);
      if (found) {
        local.bagSelectedUid = found.uid;
        local.bagSelectedSlot = null;
      }
      local.bagJumpDef = null;
    }

    let inspectedItem = null;
    if (local.bagSelectedSlot === 'robe' && wornRobe) {
      inspectedItem = wornRobe;
    } else if (local.bagSelectedSlot === 'heart' && wornHeart) {
      inspectedItem = wornHeart;
    } else if (local.bagSelectedUid) {
      inspectedItem = containerItems.find((it) => it.uid === local.bagSelectedUid) || null;
    }
    if (!inspectedItem && !local.bagSelectedSlot && containerItems.length > 0) {
      const lesson = state.story?.lesson;
      const freshBook = lesson?.bookUid && !lesson.learnedArtId &&
        containerItems.find(item => item.uid === lesson.bookUid);
      inspectedItem = freshBook || containerItems[0];
      local.bagSelectedUid = inspectedItem.uid;
    }

    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-bag',
      dataset: { testid: 'panel-bag' },
      role: 'dialog',
      'aria-label': '行囊与穿戴',
    });

    const head = el('div', { className: 'ui-panel__head' }, [
      el('div', { className: 'ui-panel__tabs' }, [
        el('button', {
          type: 'button',
          className: 'ui-panel__tab',
          dataset: { testid: 'bag-tab-bag', uiRole: 'label' },
          'aria-pressed': String(bagTab === 'bag'),
          text: '行囊',
          onClick: () => {
            bridge?.playUiClick?.();
            local.bagSelectedSlot = null;
            local.bagSelectedUid = null;
            store.dispatch({ type: 'OPEN_PANEL', panel: 'bag', bagTab: 'bag' });
          },
        }),
        el('button', {
          type: 'button',
          className: 'ui-panel__tab',
          dataset: { testid: 'bag-tab-case', uiRole: 'label' },
          'aria-pressed': String(bagTab === 'case'),
          disabled: !canAccessCase,
          title: inCombat ? '战时不可启匣' : inCourtyard ? '查看庭院家匣' : '仅城中庭院可启家匣',
          text: '家匣',
          onClick: () => {
            bridge?.playUiClick?.();
            local.bagSelectedSlot = null;
            local.bagSelectedUid = null;
            store.dispatch({ type: 'OPEN_PANEL', panel: 'bag', bagTab: 'case' });
          },
        }),
      ]),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        dataset: { testid: 'bag-close', uiRole: 'label' },
        text: '收起',
        onClick: closePanel,
      }),
    ]);

    const portraitBox = el('div', { className: 'ui-bag__portrait-box' });
    const portraitUrl = getPortraitUrl(
      bridge,
      state.hero?.gender || 'male',
      state.loadout?.robe || 'bamboo',
    );
    if (portraitUrl) {
      portraitBox.appendChild(
        el('img', { src: portraitUrl, alt: state.hero?.name || '主角' }),
      );
    }

    const robeDef = wornRobe ? getItemDef(wornRobe.def) : null;
    const heartDef = wornHeart ? getItemDef(wornHeart.def) : null;
    const robeTemperSuffix = wornRobe?.temperLevel > 0 ? `+${wornRobe.temperLevel}` : '';
    const heartTemperSuffix = wornHeart?.temperLevel > 0 ? `+${wornHeart.temperLevel}` : '';

    const slotRobeBtn = el(
      'button',
      {
        type: 'button',
        className: 'ui-bag__slot',
        dataset: { testid: 'bag-slot-robe' },
        'aria-pressed': String(local.bagSelectedSlot === 'robe'),
        onClick: () => {
          bridge?.playUiClick?.();
          local.bagSelectedSlot = 'robe';
          local.bagSelectedUid = wornRobe?.uid || null;
          forceRerender();
        },
      },
      [
        createSpriteIcon(bridge, 'item', wornRobe?.def || 'bamboo', '衣', 28),
        el('span', { className: 'ui-bag__slot-meta' }, [
          el('span', { className: 'ui-bag__slot-type', text: '法衣' }),
          el('span', {
            className: 'ui-bag__slot-name',
            dataset: { uiRole: 'label' },
            text: formatShortLabel(`${robeDef?.name || '未着'}${robeTemperSuffix}`, 6),
          }),
        ]),
      ],
    );

    const slotHeartBtn = el(
      'button',
      {
        type: 'button',
        className: 'ui-bag__slot',
        dataset: { testid: 'bag-slot-heart' },
        'aria-pressed': String(local.bagSelectedSlot === 'heart'),
        onClick: () => {
          bridge?.playUiClick?.();
          local.bagSelectedSlot = 'heart';
          local.bagSelectedUid = wornHeart?.uid || null;
          forceRerender();
        },
      },
      [
        createSpriteIcon(bridge, 'item', wornHeart?.def || 'charm', '佩', 28),
        el('span', { className: 'ui-bag__slot-meta' }, [
          el('span', { className: 'ui-bag__slot-type', text: '佩饰' }),
          el('span', {
            className: 'ui-bag__slot-name',
            dataset: { uiRole: 'label' },
            text: formatShortLabel(`${heartDef?.name || '空置'}${heartTemperSuffix}`, 6),
          }),
        ]),
      ],
    );

    const loadout = state.loadout || { maxHp: 80, maxQi: 100, speed: 184, ward: false, discount: 0 };
    const speedPct = Math.round(((loadout.speed || 184) / 184 - 1) * 100);
    const thirdStat = loadout.damageReduction > 0
      ? `减伤 ${Math.round(loadout.damageReduction * 100)}%`
      : loadout.ward
        ? '首击护'
        : '无护盾';
    const statsGrid = el('div', { className: 'ui-bag__stats' }, [
      el('span', { className: 'ui-bag__stat-chip', text: `气血 ${loadout.maxHp}` }),
      el('span', { className: 'ui-bag__stat-chip', text: `移速 +${Math.max(0, speedPct)}%` }),
      el('span', { className: 'ui-bag__stat-chip', text: thirdStat }),
      el('span', {
        className: 'ui-bag__stat-chip',
        text: loadout.discount > 0 ? `省${loadout.discount}气` : '常耗气',
      }),
    ]);

    const figureCol = el('div', { className: 'ui-bag__figure' }, [
      portraitBox,
      el('div', { className: 'ui-bag__slots' }, [slotRobeBtn, slotHeartBtn]),
      statsGrid,
    ]);

    const filtersRow = el('div', { className: 'ui-bag__filters' }, [
      ...BAG_FILTERS.map((f) =>
        el('button', {
          type: 'button',
          className: 'ui-bag__filter',
          dataset: { testid: `bag-filter-${f.id}`, uiRole: 'label' },
          'aria-pressed': String(local.bagFilter === f.id),
          text: f.label,
          onClick: () => {
            bridge?.playUiClick?.();
            local.bagFilter = f.id;
            local.bagSelectedSlot = null;
            local.bagSelectedUid = null;
            forceRerender();
          },
        }),
      ),
      inCombat
        ? el('span', {
            className: 'ui-tag ui-tag--cinnabar ui-bag__combat-tag',
            dataset: { uiRole: 'tag' },
            text: '战时暂歇',
          })
        : null,
    ]);

    const grid = el(
      'div',
      { className: 'ui-bag__grid' },
      containerItems.length > 0
        ? containerItems.map((item) => {
            const def = getItemDef(item.def);
            const selected =
              !local.bagSelectedSlot && inspectedItem && inspectedItem.uid === item.uid;
            return el(
              'button',
              {
                type: 'button',
                className: 'ui-bag__item',
                dataset: {
                  testid: `bag-item-${item.def}`,
                  uid: item.uid,
                },
                'aria-pressed': String(selected),
                onClick: () => {
                  bridge?.playUiClick?.();
                  local.bagSelectedSlot = null;
                  local.bagSelectedUid = item.uid;
                  forceRerender();
                },
              },
              [
                createSpriteIcon(bridge, 'item', item.def, def.name, 32),
                el('span', {
                  className: 'ui-bag__item-name',
                  dataset: { uiRole: 'label' },
                  text: formatShortLabel(def.name, 6),
                }),
                item.qty > 1
                  ? el('span', { className: 'ui-bag__item-qty', text: String(item.qty) })
                  : item.temperLevel > 0
                    ? el('span', { className: 'ui-bag__item-qty', text: `+${item.temperLevel}` })
                    : null,
              ],
            );
          })
        : [el('div', { className: 'ui-bag__empty', text: '此栏暂无物件' })],
    );

    const inspector = el('div', { className: 'ui-bag__inspector' });
    if (inspectedItem) {
      const def = getItemDef(inspectedItem.def);
      const isWorn = inspectedItem.place === 'worn';
      const isInBag = inspectedItem.place === 'bag';
      const isInCase = inspectedItem.place === 'case';
      const isBook = Boolean(def.teaches) || inspectedItem.def.startsWith('text.');
      const isEquippable = def.equip === 'robe' || def.equip === 'heart';
      const isTalisman =
        inspectedItem.def === 'ward_talisman' || inspectedItem.def === 'thunder_talisman';
      const isConsumable =
        inspectedItem.def === 'elixir' ||
        inspectedItem.def === 'stone' ||
        inspectedItem.def === 'peiyuan_pill' ||
        inspectedItem.def === 'qingxin_powder' ||
        inspectedItem.def === 'xuanling_dew' ||
        inspectedItem.def === 'jiuzhuan_pill' ||
        Boolean(def.permanentHpBonus > 0 || def.permanentQiBonus > 0 || def.restoreXp > 0);

      const actions = [];

      if (isBook && isInBag) {
        actions.push(
          el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--primary',
            dataset: { testid: 'bag-action-learn', uiRole: 'label' },
            disabled: inCombat,
            text: '学习',
            onClick: () => {
              bridge?.playUiClick?.();
              store.dispatch({ type: 'LEARN_BOOK', uid: inspectedItem.uid });
            },
          }),
        );
      }

      if (isEquippable && isInBag) {
        actions.push(
          el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--primary',
            dataset: { testid: 'bag-action-equip', uiRole: 'label' },
            disabled: inCombat,
            text: '穿戴',
            onClick: () => {
              bridge?.playUiClick?.();
              store.dispatch({ type: 'EQUIP_ITEM', uid: inspectedItem.uid });
            },
          }),
        );
      }

      if (isWorn && def.equip === 'heart') {
        actions.push(
          el('button', {
            type: 'button',
            className: 'ui-btn',
            dataset: { testid: 'bag-action-unequip', uiRole: 'label' },
            disabled: inCombat,
            text: '卸下',
            onClick: () => {
              bridge?.playUiClick?.();
              store.dispatch({ type: 'UNEQUIP_SLOT', slot: 'heart' });
              local.bagSelectedSlot = null;
            },
          }),
        );
      }

      if (isConsumable && isInBag) {
        const usableInCombat =
          inspectedItem.def === 'elixir' || inspectedItem.def === 'stone';
        actions.push(
          el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--jade',
            dataset: { testid: 'bag-action-use', uiRole: 'label' },
            disabled: inCombat && !usableInCombat,
            text: inspectedItem.def === 'stone' ? '汲取' : '服用',
            onClick: () => {
              bridge?.playUiClick?.();
              store.dispatch({ type: 'USE_ITEM', uid: inspectedItem.uid });
            },
          }),
        );
      }

      if (isTalisman && isInBag) {
        const isEquippedTal = state.cultivation?.equippedTalisman === inspectedItem.def;
        actions.push(
          el('button', {
            type: 'button',
            className: isEquippedTal ? 'ui-btn ui-btn--jade' : 'ui-btn ui-btn--primary',
            dataset: { testid: 'bag-action-use', uiRole: 'label' },
            text: inCombat ? '催动' : isEquippedTal ? '已配四槽' : '配入四槽',
            onClick: () => {
              bridge?.playUiClick?.();
              if (inCombat) {
                store.dispatch({ type: 'USE_COMBAT_TALISMAN', def: inspectedItem.def });
              } else {
                store.dispatch({ type: 'SET_EQUIPPED_TALISMAN', def: inspectedItem.def });
              }
            },
          }),
        );
      }

      if (canAccessCase && (isInBag || isInCase)) {
        actions.push(
          el('button', {
            type: 'button',
            className: 'ui-btn',
            dataset: { testid: 'bag-action-transfer', uiRole: 'label' },
            text: isInBag ? '存入' : '取出',
            onClick: () => {
              bridge?.playUiClick?.();
              store.dispatch({
                type: 'TRANSFER_ITEM',
                uid: inspectedItem.uid,
                targetPlace: isInBag ? 'case' : 'bag',
              });
            },
          }),
        );
      }

      inspector.append(
        el('div', { className: 'ui-bag__insp-head' }, [
          el('span', { className: 'ui-bag__insp-name', text: formatShortLabel(def.name, 6) }),
          el('span', {
            className: 'ui-tag',
            dataset: { uiRole: 'tag' },
            text: formatShortLabel(def.tag || def.category || '物件', 4),
          }),
          isWorn
            ? el('span', { className: 'ui-tag ui-tag--jade', text: '已穿戴' })
            : null,
          inspectedItem.temperLevel > 0
            ? el('span', {
                className: 'ui-tag ui-tag--cinnabar',
                dataset: { uiRole: 'tag' },
                text: inspectedItem.temperLevel >= 2 ? '精炼+2' : '淬灵+1',
              })
            : null,
        ]),
        el('p', {
          className: 'ui-bag__insp-note',
          dataset: { uiRole: 'detail' },
          text: formatDetail(
            inCombat && isEquippable
              ? '战时不可换装，可服回气丹或汲取灵石。'
              : def.note || '随身物件。',
            25,
          ),
        }),
        el('div', { className: 'ui-bag__insp-actions' }, actions),
      );
    } else if (local.bagSelectedSlot === 'heart' && !wornHeart) {
      inspector.append(
        el('div', { className: 'ui-bag__insp-head' }, [
          el('span', { className: 'ui-bag__insp-name', text: '佩饰空置' }),
        ]),
        el('p', {
          className: 'ui-bag__insp-note',
          dataset: { uiRole: 'detail' },
          text: '可自右侧行囊择佩穿戴。',
        }),
      );
    } else {
      inspector.append(
        el('p', {
          className: 'ui-bag__insp-note',
          dataset: { uiRole: 'detail' },
          text: '点选物件查看效用与操作。',
        }),
      );
    }

    const mainCol = el('div', { className: 'ui-bag__main' }, [
      filtersRow,
      grid,
      inspector,
    ]);

    panel.append(head, el('div', { className: 'ui-bag__body' }, [figureCol, mainCol]));
    return panel;
  }

  // ── 3. Journal (`panel-journal`: 约定 / 经历 / 人物) ────────────────────
  function renderJournal(state) {
    const journal = state.journal || { trackedId: null, agreements: [], records: [] };
    const agreements = Array.isArray(journal.agreements) ? journal.agreements : [];
    const records = Array.isArray(journal.records) ? journal.records : [];
    const codex =
      typeof bridge?.getNpcCodex === 'function'
        ? bridge.getNpcCodex() || []
        : [];
    const tab = local.journalTab || 'agreements';
    const isAgreements = tab === 'agreements';
    const isRecords = tab === 'records';
    const isCodex = tab === 'codex';
    const list = isCodex ? codex : isRecords ? records : agreements;

    let selected = list.find((e) => e.id === local.journalSelectedId) || list[0] || null;
    if (selected) local.journalSelectedId = selected.id;

    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-journal',
      dataset: { testid: 'panel-journal' },
      role: 'dialog',
      'aria-label': '行记',
    });

    const head = el('div', { className: 'ui-panel__head' }, [
      el('div', { className: 'ui-panel__tabs' }, [
        el('button', {
          type: 'button',
          className: 'ui-panel__tab',
          dataset: { testid: 'journal-tab-agreements', uiRole: 'label' },
          'aria-pressed': String(isAgreements),
          text: '约定',
          onClick: () => {
            bridge?.playUiClick?.();
            local.journalTab = 'agreements';
            local.journalSelectedId = null;
            forceRerender();
          },
        }),
        el('button', {
          type: 'button',
          className: 'ui-panel__tab',
          dataset: { testid: 'journal-tab-records', uiRole: 'label' },
          'aria-pressed': String(isRecords),
          text: '经历',
          onClick: () => {
            bridge?.playUiClick?.();
            local.journalTab = 'records';
            local.journalSelectedId = null;
            forceRerender();
          },
        }),
        el('button', {
          type: 'button',
          className: 'ui-panel__tab',
          dataset: { testid: 'journal-tab-codex', uiRole: 'label' },
          'aria-pressed': String(isCodex),
          text: '人物',
          onClick: () => {
            bridge?.playUiClick?.();
            local.journalTab = 'codex';
            local.journalSelectedId = null;
            forceRerender();
          },
        }),
      ]),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        dataset: { testid: 'journal-close', uiRole: 'label' },
        text: '收起',
        onClick: closePanel,
      }),
    ]);

    const listCol = el(
      'div',
      { className: 'ui-journal__list' },
      list.length > 0
        ? list.map((entry) =>
            el(
              'button',
              {
                type: 'button',
                className: 'ui-journal__entry-btn',
                dataset: {
                  testid: isCodex
                    ? `journal-codex-${entry.id}`
                    : `journal-entry-${entry.id}`,
                },
                'aria-pressed': String(selected?.id === entry.id),
                onClick: () => {
                  bridge?.playUiClick?.();
                  local.journalSelectedId = entry.id;
                  forceRerender();
                },
              },
              [
                el('span', {
                  className: 'ui-journal__entry-title',
                  dataset: { uiRole: 'label' },
                  text: formatShortLabel(isCodex ? entry.name : entry.title, 6),
                }),
                isCodex
                  ? entry.affinityTag
                    ? el('span', {
                        className: 'ui-tag ui-tag--jade',
                        dataset: { uiRole: 'tag' },
                        text: formatShortLabel(entry.affinityTag, 4),
                      })
                    : null
                  : entry.tag
                    ? el('span', {
                        className: `ui-tag${journal.trackedId === entry.id ? ' ui-tag--jade' : ''}`,
                        dataset: { uiRole: 'tag' },
                        text: formatShortLabel(entry.tag, 4),
                      })
                    : null,
              ],
            ),
          )
        : [
            el('div', {
              className: 'ui-bag__empty',
              text: isCodex ? '尚无结识人物' : isAgreements ? '暂无未了约定' : '暂无已成经历',
            }),
          ],
    );

    const detailCol = el('div', { className: 'ui-journal__detail' });
    if (selected && isCodex) {
      const facts = Array.isArray(selected.facts) ? selected.facts : [];
      const codexNodes = [
        el('div', { className: 'ui-codex__head' }, [
          createNpcPortrait(bridge, selected.portraitKey, selected.name),
          el('div', { className: 'ui-codex__head-meta' }, [
            el('div', { className: 'ui-codex__name-row' }, [
              el('h3', {
                className: 'ui-journal__detail-title',
                text: formatShortLabel(selected.name, 6),
              }),
              selected.roleTag
                ? el('span', { className: 'ui-tag', dataset: { uiRole: 'tag' }, text: formatShortLabel(selected.roleTag, 4) })
                : null,
              selected.affinityTag
                ? el('span', { className: 'ui-tag ui-tag--jade', dataset: { uiRole: 'tag' }, text: formatShortLabel(selected.affinityTag, 4) })
                : null,
            ]),
            selected.sceneName
              ? el('span', { className: 'ui-journal__meta', text: `常驻：${formatShortLabel(selected.sceneName, 6)}` })
              : null,
          ]),
        ]),
        selected.knownLine
          ? el('div', {
              className: 'ui-journal__next',
              dataset: { uiRole: 'detail' },
              text: formatDetail(selected.knownLine, 25),
            })
          : null,
        facts.length > 0
          ? el(
              'ul',
              { className: 'ui-codex__facts' },
              facts.map((f) => el('li', { text: String(f) })),
            )
          : null,
      ].filter(Boolean);

      // Companion Assist Invite / Dismiss row (`同道助战`)
      const compList = getCompanionsList(bridge);
      const inferredComp =
        (selected.companionId ? getCompanionMeta(selected.companionId, bridge) : null) ||
        compList.find((c) => c.npcId === selected.id || c.id === selected.id) ||
        null;
      const compId = selected.companionId || inferredComp?.id || null;
      if (compId) {
        const unlockedSet = new Set(
          Array.isArray(state.cultivation?.unlockedCompanions)
            ? state.cultivation.unlockedCompanions
            : [],
        );
        const isUnlocked = Boolean(
          selected.companionUnlocked ?? unlockedSet.has(compId),
        );
        const isActive = Boolean(
          selected.companionActive ?? state.cultivation?.activeCompanion === compId,
        );
        const skillLabel =
          selected.companionSkill || inferredComp?.skillName || '同道助战';
        const compTag = selected.companionTag || inferredComp?.tag || '助战';
        codexNodes.push(
          el('div', { className: 'ui-codex__companion' }, [
            el('div', { className: 'ui-codex__companion-info' }, [
              el('span', {
                className: 'ui-codex__companion-skill',
                dataset: { uiRole: 'sublabel' },
                text: `助战·${formatShortLabel(skillLabel, 4)}`,
              }),
              el('span', {
                className: `ui-tag${isActive ? ' ui-tag--jade' : ''}`,
                dataset: { uiRole: 'tag' },
                text: isActive ? '同行中' : formatShortLabel(compTag, 4),
              }),
            ]),
            el('button', {
              type: 'button',
              className: isActive
                ? 'ui-btn ui-btn--ghost'
                : isUnlocked
                  ? 'ui-btn ui-btn--jade'
                  : 'ui-btn ui-btn--ghost',
              dataset: { testid: 'journal-companion-btn', uiRole: 'label' },
              disabled: !isUnlocked,
              'aria-pressed': String(isActive),
              text: !isUnlocked ? '待结缘' : isActive ? '暂撤' : '邀同道',
              onClick: () => {
                bridge?.playUiClick?.();
                store.dispatch({
                  type: 'SET_ACTIVE_COMPANION',
                  companionId: isActive ? null : compId,
                });
              },
            }),
          ]),
        );
      }
      detailCol.append(...codexNodes);
    } else if (selected) {
      const isTracked = isAgreements && journal.trackedId === selected.id;
      const relatedItems = Array.isArray(selected.items) ? selected.items : [];

      detailCol.append(
        ...[
          el('div', { className: 'ui-journal__detail-head' }, [
            el('h3', {
              className: 'ui-journal__detail-title',
              text: formatShortLabel(selected.title, 6),
            }),
            selected.tag
              ? el('span', { className: 'ui-tag', text: formatShortLabel(selected.tag, 4) })
              : null,
          ]),
          el('div', { className: 'ui-journal__meta' }, [
            selected.issuer ? el('span', { text: `托付：${selected.issuer}` }) : null,
            selected.location ? el('span', { text: `地点：${selected.location}` }) : null,
          ]),
          selected.nextStep || selected.outcome
            ? el('div', {
                className: 'ui-journal__next',
                dataset: { uiRole: 'detail' },
                text: formatDetail(selected.nextStep || selected.outcome, 25),
              })
            : null,
          selected.summary
            ? el('p', { className: 'ui-journal__summary', text: selected.summary })
            : null,
        ].filter(Boolean),
      );

      if (relatedItems.length > 0) {
        const itemsRow = el('div', { className: 'ui-journal__items' }, [
          el('span', { style: { fontSize: '12px', color: 'var(--paper-muted)' }, text: '相关物件：' }),
          ...relatedItems.map((defKey, idx) => {
            const def = getItemDef(defKey);
            return el('button', {
              type: 'button',
              className: 'ui-btn ui-btn--ghost',
              dataset: idx === 0 ? { testid: 'journal-jump-bag', uiRole: 'label' } : { uiRole: 'label' },
              text: formatShortLabel(def.name, 6),
              onClick: () => {
                bridge?.playUiClick?.();
                local.bagFilter = 'all';
                local.bagSelectedSlot = null;
                local.bagJumpDef = defKey;
                store.dispatch({ type: 'OPEN_PANEL', panel: 'bag', bagTab: 'bag' });
              },
            });
          }),
        ]);
        detailCol.appendChild(itemsRow);
      }

      if (isAgreements) {
        const footer = el('div', { className: 'ui-journal__footer' }, [
          el('button', {
            type: 'button',
            className: isTracked ? 'ui-btn ui-btn--jade' : 'ui-btn',
            dataset: { testid: 'journal-track-btn', uiRole: 'label' },
            text: isTracked ? '已追踪' : '追踪',
            onClick: () => {
              bridge?.playUiClick?.();
              store.dispatch({
                type: 'SET_TRACKED_AGREEMENT',
                id: isTracked ? null : selected.id,
              });
            },
          }),
        ]);
        if (relatedItems.length === 0) {
          footer.appendChild(
            el('button', {
              type: 'button',
              className: 'ui-btn ui-btn--ghost',
              dataset: { testid: 'journal-jump-bag', uiRole: 'label' },
              text: '看行囊',
              onClick: () => {
                bridge?.playUiClick?.();
                store.dispatch({ type: 'OPEN_PANEL', panel: 'bag', bagTab: 'bag' });
              },
            }),
          );
        }
        detailCol.appendChild(footer);
      }
    } else {
      detailCol.appendChild(
        el('p', { className: 'ui-journal__summary', text: '暂未记下条目。' }),
      );
    }

    let sealsStrip = null;
    if (isRecords) {
      const sealDefs = getSealsList(bridge);
      const unlockedSeals = new Set(Array.isArray(state.seals) ? state.seals : []);
      sealsStrip = el(
        'div',
        {
          className: 'ui-journal__seals',
          dataset: { testid: 'journal-seals' },
        },
        [
          el('div', { className: 'ui-journal__seals-head' }, [
            el('span', { className: 'ui-cult__section-label', text: '历程印记' }),
            el('span', {
              className: 'ui-tag',
              dataset: { uiRole: 'sublabel' },
              text: `已得 ${unlockedSeals.size}/${sealDefs.length}`,
            }),
          ]),
          el(
            'div',
            {
              className: 'ui-journal__seals-grid',
              dataset: { cols: sealDefs.length === 9 ? '3' : '4' },
            },
            sealDefs.map((s) => {
              const unlocked = unlockedSeals.has(s.id);
              return el('span', {
                className: `ui-journal__seal${unlocked ? ' ui-journal__seal--on' : ''}`,
                dataset: {
                  testid: `seal-badge-${s.id}`,
                  unlocked: String(unlocked),
                  uiRole: 'tag',
                },
                title: s.note || s.name,
                text: formatShortLabel(s.name, 4),
              });
            }),
          ),
        ],
      );
    }

    panel.append(
      ...[head, sealsStrip, el('div', { className: 'ui-journal__body' }, [listCol, detailCol])].filter(Boolean),
    );
    return panel;
  }

  // ── 4. Shop Panel (`panel-shop`) ────────────────────────────────────────
  function renderShop(state) {
    const shopId = state.activeShopId || 'herbalist-shop';
    const rawCatalog =
      (typeof bridge?.getShopCatalog === 'function'
        ? bridge.getShopCatalog(shopId)
        : null) || getShopCatalog(shopId, state);
    const shopName =
      rawCatalog?.name || rawCatalog?.title || SHOP_NAMES[shopId] || '坊市商摊';
    const items = Array.isArray(rawCatalog)
      ? rawCatalog
      : Array.isArray(rawCatalog?.items)
        ? rawCatalog.items
        : [];
    const stones =
      typeof rawCatalog?.stones === 'number' ? rawCatalog.stones : countBagStones(state);

    let selected =
      items.find((it) => (it.id || it.itemId) === local.shopSelectedId) || items[0] || null;
    if (selected) local.shopSelectedId = selected.id || selected.itemId;

    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-shop',
      dataset: { testid: 'panel-shop' },
      role: 'dialog',
      'aria-label': shopName,
    });

    const head = el('div', { className: 'ui-panel__head' }, [
      el('div', { className: 'ui-worldmap__head-left' }, [
        el('h2', { className: 'ui-panel__title', text: formatShortLabel(shopName, 6) }),
        el('span', {
          className: 'ui-tag',
          dataset: { uiRole: 'sublabel' },
          text: `灵石${stones}`,
        }),
      ]),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        dataset: { testid: 'shop-close', uiRole: 'label' },
        text: '收起',
        onClick: closePanel,
      }),
    ]);

    const listCol = el(
      'div',
      { className: 'ui-shop__list' },
      items.length > 0
        ? items.map((entry) => {
            const itemId = entry.id || entry.itemId;
            const def = getItemDef(entry.def);
            const isSel = selected && (selected.id || selected.itemId) === itemId;
            const soldOut = Boolean(entry.soldOut || entry.owned || entry.stock === 0);
            const price = entry.price ?? entry.cost ?? 1;
            return el(
              'button',
              {
                type: 'button',
                className: 'ui-shop__item-btn',
                dataset: { testid: `shop-item-${itemId}` },
                'aria-pressed': String(Boolean(isSel)),
                onClick: () => {
                  bridge?.playUiClick?.();
                  local.shopSelectedId = itemId;
                  forceRerender();
                },
              },
              [
                createSpriteIcon(bridge, 'item', entry.def, def.name, 30),
                el('span', { className: 'ui-shop__item-meta' }, [
                  el('span', {
                    className: 'ui-shop__item-name',
                    dataset: { uiRole: 'label' },
                    text: formatShortLabel(entry.name || def.name, 6),
                  }),
                  el('span', {
                    className: 'ui-shop__item-price',
                    dataset: { uiRole: 'sublabel' },
                    text: soldOut ? '已售罄' : `${price}枚灵石`,
                  }),
                ]),
                entry.owned
                  ? el('span', { className: 'ui-tag ui-tag--jade', text: '已有' })
                  : null,
              ],
            );
          })
        : [el('div', { className: 'ui-bag__empty', text: '此时暂无在售货品' })],
    );

    const detailCol = el('div', { className: 'ui-shop__detail' });
    if (selected) {
      const itemId = selected.id || selected.itemId;
      const def = getItemDef(selected.def);
      const price = selected.price ?? selected.cost ?? 1;
      const soldOut = Boolean(selected.soldOut || selected.owned || selected.stock === 0);
      const canBuy =
        typeof selected.canBuy === 'boolean'
          ? selected.canBuy
          : !soldOut && stones >= price && selected.disabled !== true;
      const qtySuffix = selected.qty > 1 ? `×${selected.qty}` : '';

      detailCol.append(
        el('div', { className: 'ui-craft__head' }, [
          createSpriteIcon(bridge, 'item', selected.def, def.name, 42),
          el('div', { className: 'ui-craft__head-text' }, [
            el('h3', {
              className: 'ui-craft__title',
              text: `${formatShortLabel(selected.name || def.name, 6)}${qtySuffix}`,
            }),
            el('span', {
              className: 'ui-tag',
              dataset: { uiRole: 'tag' },
              text: formatShortLabel(selected.tag || def.tag || def.category || '货品', 4),
            }),
          ]),
        ]),
        el('p', {
          className: 'ui-craft__note',
          dataset: { uiRole: 'detail' },
          text: formatDetail(
            selected.disabledReason || rawCatalog?.closedReason || selected.note || def.note || '坊市正货，童叟无欺。',
            25,
          ),
        }),
        el('div', { className: 'ui-shop__footer' }, [
          el('span', {
            className: stones >= price ? 'ui-tag ui-tag--jade' : 'ui-tag ui-tag--cinnabar',
            text: `价 ${price} 灵石`,
          }),
          el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--primary',
            dataset: { testid: 'shop-buy-btn', uiRole: 'label' },
            disabled: !canBuy,
            text: soldOut ? '已购' : stones < price ? '灵石不足' : '购入',
            onClick: () => {
              bridge?.playUiClick?.();
              store.dispatch({ type: 'BUY_SHOP_ITEM', shopId, itemId });
            },
          }),
        ]),
      );
    } else {
      detailCol.appendChild(
        el('p', {
          className: 'ui-craft__note',
          dataset: { uiRole: 'detail' },
          text: '此时商摊尚未开张。',
        }),
      );
    }

    panel.append(head, el('div', { className: 'ui-shop__body' }, [listCol, detailCol]));
    return panel;
  }

  // ── 4.5 Forge Tempering Panel (`panel-forge`) ───────────────────────────
  function renderForge(state) {
    const items = Array.isArray(state.inventory?.items) ? state.inventory.items : [];
    const gearItems = items.filter((it) => {
      if (it.place !== 'worn' && it.place !== 'bag') return false;
      const def = getItemDef(it.def);
      return def.equip === 'robe' || def.equip === 'heart';
    });
    const stones = countBagStones(state);

    let selected =
      gearItems.find((it) => it.uid === local.forgeSelectedUid) || gearItems[0] || null;
    if (selected) local.forgeSelectedUid = selected.uid;

    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-forge',
      dataset: { testid: 'panel-forge' },
      role: 'dialog',
      'aria-label': '百炼淬器',
    });

    const head = el('div', { className: 'ui-panel__head' }, [
      el('div', { className: 'ui-worldmap__head-left' }, [
        el('h2', { className: 'ui-panel__title', text: '百炼淬器' }),
        el('span', { className: 'ui-tag', dataset: { uiRole: 'sublabel' }, text: `灵石${stones}` }),
      ]),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        dataset: { testid: 'forge-close', uiRole: 'label' },
        text: '收起',
        onClick: closePanel,
      }),
    ]);

    const listCol = el(
      'div',
      { className: 'ui-shop__list' },
      gearItems.length > 0
        ? gearItems.map((it) => {
            const def = getItemDef(it.def);
            const lv = it.temperLevel || 0;
            const lvTag = lv >= 2 ? '精炼+2' : lv === 1 ? '淬灵+1' : '未淬';
            return el(
              'button',
              {
                type: 'button',
                className: 'ui-shop__item-btn',
                dataset: { testid: `forge-item-${it.uid}` },
                'aria-pressed': String(selected?.uid === it.uid),
                onClick: () => {
                  bridge?.playUiClick?.();
                  local.forgeSelectedUid = it.uid;
                  forceRerender();
                },
              },
              [
                createSpriteIcon(bridge, 'item', it.def, def.name, 30),
                el('span', { className: 'ui-shop__item-meta' }, [
                  el('span', {
                    className: 'ui-shop__item-name',
                    dataset: { uiRole: 'label' },
                    text: formatShortLabel(def.name, 6),
                  }),
                  el('span', {
                    className: 'ui-shop__item-price',
                    dataset: { uiRole: 'sublabel' },
                    text: it.place === 'worn' ? `已穿 · ${lvTag}` : lvTag,
                  }),
                ]),
              ],
            );
          })
        : [el('div', { className: 'ui-bag__empty', text: '暂无可淬炼法衣佩饰' })],
    );

    const detailCol = el('div', { className: 'ui-shop__detail' });
    if (selected) {
      const def = getItemDef(selected.def);
      const spec =
        (typeof bridge?.getTemperSpec === 'function'
          ? bridge.getTemperSpec(selected.uid)
          : null) || getTemperSpec(selected, state.inventory);
      const lv = selected.temperLevel || 0;
      const maxed = Boolean(spec?.maxLevel ?? spec?.maxed ?? lv >= 2);
      const ingredients = Array.isArray(spec?.ingredients) ? spec.ingredients : [];
      const canTemper = Boolean(spec ? spec.canTemper : !maxed && stones >= 2);

      const ingChips = ingredients.map((ing) => {
        const idef = getItemDef(ing.def);
        const owned =
          typeof ing.have === 'number'
            ? ing.have
            : items.reduce(
                (s, r) => (r.place === 'bag' && r.def === ing.def ? s + r.qty : s),
                0,
              );
        return el('span', {
          className: `ui-tag${owned >= ing.qty ? ' ui-tag--jade' : ' ui-tag--cinnabar'}`,
          text: `${formatShortLabel(idef.name, 6)} ${owned}/${ing.qty}`,
        });
      });

      const detailLine = maxed
        ? spec?.bonusText || '此件已臻精炼圆满之境。'
        : spec?.bonusText || spec?.preview || spec?.reason || '借寒石赤砂淬炼，稳步增幅气血或灵气。';

      const statDiffRows =
        Array.isArray(spec?.statDiffs) && spec.statDiffs.length > 0
          ? spec.statDiffs.map((d) => ({
              label: d.label,
              before: String(d.before),
              after: !maxed && d.after !== undefined && String(d.after) !== String(d.before) ? String(d.after) : null,
              delta: '',
            }))
          : buildForgeStatDiffRows(selected, def, lv, maxed);
      const statDiffBox =
        statDiffRows.length > 0
          ? el(
              'div',
              {
                className: 'ui-forge__diff',
                dataset: { testid: 'forge-stat-diff' },
              },
              statDiffRows.map((r) =>
                el('div', { className: 'ui-forge__diff-row' }, [
                  el('span', { className: 'ui-forge__diff-k', text: r.label }),
                  el('span', { className: 'ui-forge__diff-v' }, [
                    el('span', { className: 'ui-forge__diff-cur', text: r.before }),
                    r.after
                      ? el('span', { className: 'ui-forge__diff-arrow', text: ' → ' })
                      : null,
                    r.after
                      ? el('span', { className: 'ui-forge__diff-next', text: r.after })
                      : null,
                    r.delta
                      ? el('span', { className: 'ui-tag ui-tag--jade', text: r.delta })
                      : null,
                  ]),
                ]),
              ),
            )
          : null;

      detailCol.append(
        ...[
          el('div', { className: 'ui-craft__head' }, [
            createSpriteIcon(bridge, 'item', selected.def, def.name, 42),
            el('div', { className: 'ui-craft__head-text' }, [
              el('h3', {
                className: 'ui-craft__title',
                text: formatShortLabel(def.name, 6),
              }),
              el('span', {
                className: `ui-tag${lv > 0 ? ' ui-tag--cinnabar' : ''}`,
                dataset: { uiRole: 'tag' },
                text: lv >= 2 ? '精炼+2' : lv === 1 ? '淬灵+1' : '未淬',
              }),
            ]),
          ]),
          el('p', {
            className: 'ui-craft__note',
            dataset: { uiRole: 'detail' },
            text: formatDetail(detailLine, 25),
          }),
          statDiffBox,
          ingChips.length > 0 ? el('div', { className: 'ui-craft__ings' }, ingChips) : null,
          el('div', { className: 'ui-shop__footer' }, [
            el('span', {
              className: 'ui-tag',
              text: maxed ? '已达上限' : `升至 +${lv + 1}`,
            }),
            el('button', {
              type: 'button',
              className: 'ui-btn ui-btn--primary',
              dataset: { testid: 'forge-temper-btn', uiRole: 'label' },
              disabled: !canTemper || maxed,
              text: maxed ? '已精炼' : '淬炼',
              onClick: () => {
                bridge?.playUiClick?.();
                store.dispatch({ type: 'TEMPER_GEAR', uid: selected.uid });
              },
            }),
          ]),
        ].filter(Boolean),
      );
    }

    panel.append(head, el('div', { className: 'ui-shop__body' }, [listCol, detailCol]));
    return panel;
  }

  // ── 4.6 South Street Bounty Board (`panel-bounty`) ──────────────────────
  function renderBounty(state) {
    const list =
      typeof bridge?.getBountyBoardData === 'function'
        ? bridge.getBountyBoardData() || []
        : [];
    let selected = list.find((b) => b.id === local.bountySelectedId) || list[0] || null;
    if (selected) local.bountySelectedId = selected.id;

    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-bounty',
      dataset: { testid: 'panel-bounty' },
      role: 'dialog',
      'aria-label': '城南悬赏',
    });

    const head = el('div', { className: 'ui-panel__head' }, [
      el('h2', { className: 'ui-panel__title', text: '城南悬赏' }),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        dataset: { testid: 'bounty-close', uiRole: 'label' },
        text: '收起',
        onClick: closePanel,
      }),
    ]);

    const body = el('div', { className: 'ui-bounty__body' });
    if (list.length === 0) {
      body.appendChild(el('div', { className: 'ui-bag__empty', text: '暂未张贴悬赏榜文' }));
    } else {
      for (const b of list) {
        const isSel = selected?.id === b.id;
        const btnLabel =
          b.status === 'ready' || b.canClaim
            ? '领赏'
            : b.status === 'available' || b.canAccept
              ? '揭榜'
              : b.status === 'claimed'
                ? '已领赏'
                : '进行中';
        const actionDisabled = !(b.canAccept || b.canClaim);
        const tagClass =
          b.status === 'ready' || b.canClaim
            ? 'ui-tag ui-tag--cinnabar'
            : b.status === 'claimed'
              ? 'ui-tag ui-tag--jade'
              : 'ui-tag';

        body.appendChild(
          el(
            'div',
            {
              className: `ui-bounty__card${isSel ? ' ui-bounty__card--sel' : ''}`,
              dataset: { testid: `bounty-card-${b.id}` },
              onClick: () => {
                if (local.bountySelectedId !== b.id) {
                  local.bountySelectedId = b.id;
                  forceRerender();
                }
              },
            },
            [
              el('div', { className: 'ui-bounty__info' }, [
                el('div', { className: 'ui-bounty__top' }, [
                  el('span', {
                    className: 'ui-bounty__title',
                    dataset: { uiRole: 'label' },
                    text: formatShortLabel(b.title, 6),
                  }),
                  el('span', {
                    className: tagClass,
                    dataset: { uiRole: 'tag' },
                    text: formatShortLabel(b.tag || btnLabel, 4),
                  }),
                  b.location
                    ? el('span', { className: 'ui-bounty__loc', text: formatShortLabel(b.location, 6) })
                    : null,
                ]),
                el('span', {
                  className: 'ui-bounty__reward',
                  dataset: { uiRole: 'sublabel' },
                  text: formatShortLabel(b.rewardSummary || '灵石酬谢', 8),
                }),
              ]),
              el('button', {
                type: 'button',
                className: b.canClaim ? 'ui-btn ui-btn--primary' : 'ui-btn',
                dataset: { testid: `bounty-action-${b.id}`, uiRole: 'label' },
                disabled: actionDisabled,
                text: btnLabel,
                onClick: (e) => {
                  e.stopPropagation();
                  bridge?.playUiClick?.();
                  if (b.canClaim) {
                    store.dispatch({ type: 'CLAIM_BOUNTY', bountyId: b.id });
                  } else if (b.canAccept) {
                    store.dispatch({ type: 'ACCEPT_BOUNTY', bountyId: b.id });
                  }
                },
              }),
            ],
          ),
        );
      }

      if (selected) {
        body.appendChild(
          el('div', {
            className: 'ui-bounty__detail',
            dataset: { uiRole: 'detail' },
            text: formatDetail(selected.detail || '点选榜文查看悬赏详情。', 25),
          }),
        );
      }
    }

    panel.append(head, body);
    return panel;
  }

  // ── 4.7 Tea House 3-Round Dao Debate (`panel-debate`) ───────────────────
  function renderDebate(state) {
    const debate = state.debate || {
      active: false,
      round: 1,
      maxRounds: 3,
      playerScore: 0,
      opponentScore: 0,
      opponentName: '说书先生',
      opponentCue: '凝神听对方话锋，择一势应对。',
      finished: false,
      won: false,
      history: [],
    };

    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-debate',
      dataset: { testid: 'panel-debate' },
      role: 'dialog',
      'aria-label': '茶楼论道',
    });

    const head = el('div', { className: 'ui-panel__head' }, [
      el('div', { className: 'ui-worldmap__head-left' }, [
        el('h2', { className: 'ui-panel__title', text: '茶楼论道' }),
        el('span', {
          className: 'ui-tag',
          dataset: { testid: 'debate-round', uiRole: 'tag' },
          text: debate.finished ? '三合已毕' : `${debate.round}/${debate.maxRounds || 3}合`,
        }),
        el('span', {
          className: 'ui-tag ui-tag--jade',
          dataset: { testid: 'debate-score', uiRole: 'sublabel' },
          text: `我${debate.playerScore || 0}:对${debate.opponentScore || 0}`,
        }),
      ]),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        dataset: { testid: 'debate-close', uiRole: 'label' },
        text: '收起',
        onClick: closePanel,
      }),
    ]);

    const body = el('div', { className: 'ui-debate__body' });

    const cueBox = el('div', { className: 'ui-debate__opp' }, [
      createNpcPortrait(bridge, 'storyteller', debate.opponentName || '说书先生'),
      el('div', { className: 'ui-debate__opp-text' }, [
        el('span', {
          className: 'ui-debate__opp-name',
          text: formatShortLabel(debate.opponentName || '说书先生', 6),
        }),
        el('p', {
          className: 'ui-debate__cue',
          dataset: { testid: 'debate-cue', uiRole: 'detail' },
          text: formatDetail(
            debate.finished
              ? debate.won
                ? '妙言破的，先生抚掌赠以茶楼密信！'
                : '三合未分高下，稍歇片刻可再论道。'
              : debate.opponentCue || '细辨话锋虚实，攻克化、化克守、守克攻。',
            25,
          ),
        }),
      ]),
    ]);

    const history = Array.isArray(debate.history) ? debate.history : [];
    const histRow =
      history.length > 0
        ? el(
            'div',
            { className: 'ui-debate__history' },
            history.map((h, i) => {
              const rTag = h.result === 'win' ? '胜' : h.result === 'lose' ? '负' : '平';
              const cls =
                h.result === 'win'
                  ? 'ui-tag ui-tag--jade'
                  : h.result === 'lose'
                    ? 'ui-tag ui-tag--cinnabar'
                    : 'ui-tag';
              return el('span', { className: cls, text: `第${i + 1}合·${rTag}` });
            }),
          )
        : null;

    const moves = [
      { id: 'attack', key: '1', label: '直攻破势', sub: '攻克化', tag: '攻' },
      { id: 'defend', key: '2', label: '固守借力', sub: '守克攻', tag: '守' },
      { id: 'flow', key: '3', label: '顺势化锋', sub: '化克守', tag: '化' },
    ];

    const actionArea = debate.finished
      ? el('div', { className: 'ui-debate__finish' }, [
          el('span', {
            className: debate.won ? 'ui-seal' : 'ui-tag',
            text: debate.won ? '论道胜出' : '再接再厉',
          }),
          el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--primary',
            dataset: { uiRole: 'label' },
            text: '收起',
            onClick: closePanel,
          }),
        ])
      : el(
          'div',
          { className: 'ui-debate__moves' },
          moves.map((m) =>
            el(
              'button',
              {
                type: 'button',
                className: 'ui-debate__move-btn',
                dataset: { testid: `debate-move-${m.id}` },
                onClick: () => {
                  bridge?.playUiClick?.();
                  store.dispatch({ type: 'DEBATE_MOVE', move: m.id });
                },
              },
              [
                el('span', { className: 'ui-debate__move-top' }, [
                  el('kbd', { className: 'ui-kbd', text: m.key }),
                  el('span', { className: 'ui-seal', dataset: { uiRole: 'tag' }, text: m.tag }),
                ]),
                el('span', { className: 'ui-debate__move-label', dataset: { uiRole: 'label' }, text: m.label }),
                el('span', { className: 'ui-debate__move-sub', dataset: { uiRole: 'sublabel' }, text: m.sub }),
              ],
            ),
          ),
        );

    body.append(...[cueBox, histRow, actionArea].filter(Boolean));
    panel.append(head, body);
    return panel;
  }

  // ── 4.8 Moon-Bridge Guqin Resonance Puzzle (`panel-zither`) ─────────────
  function renderZither(state) {
    const z = state.zither || {
      active: true,
      phase: 1,
      maxPhases: 2,
      pattern: [0, 2, 3, 4],
      entered: [],
      cue: '依序拨动四拍五音，琴声相和即解。',
      finished: false,
      won: false,
    };
    const pattern = Array.isArray(z.pattern) ? z.pattern : [0, 2, 3, 4];
    const entered = Array.isArray(z.entered) ? z.entered : [];
    const phase = z.phase || 1;
    const maxPhases = z.maxPhases || 2;

    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-zither',
      dataset: { testid: 'panel-zither' },
      role: 'dialog',
      'aria-label': '断桥听琴',
    });

    const head = el('div', { className: 'ui-panel__head' }, [
      el('div', { className: 'ui-worldmap__head-left' }, [
        el('h2', { className: 'ui-panel__title', text: '断桥听琴' }),
        el('span', {
          className: `ui-tag${z.won ? ' ui-tag--jade' : ''}`,
          dataset: { uiRole: 'tag' },
          text: z.finished ? (z.won ? '琴心相印' : '余音未尽') : `${phase}/${maxPhases}段`,
        }),
      ]),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        dataset: { testid: 'zither-close', uiRole: 'label' },
        text: '收起',
        onClick: closePanel,
      }),
    ]);

    const cueBox = el('div', { className: 'ui-debate__opp' }, [
      createNpcPortrait(bridge, 'zitherCultivator', '断桥琴修'),
      el('div', { className: 'ui-debate__opp-text' }, [
        el('span', { className: 'ui-debate__opp-name', text: '断桥琴修' }),
        el('p', {
          className: 'ui-debate__cue',
          dataset: { uiRole: 'detail' },
          text: formatDetail(
            z.cue ||
              (z.finished
                ? '琴音清越相和，赠汝星辉佩一枚！'
                : '依序拨动四拍五音，琴声相和即解。'),
            25,
          ),
        }),
      ]),
      !z.finished
        ? el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--ghost ui-zither__listen-btn',
            dataset: { uiRole: 'label' },
            text: '听曲',
            onClick: () => {
              pattern.forEach((nIdx, bi) => {
                setTimeout(() => {
                  bridge?.playZitherNote?.(nIdx);
                }, bi * 260);
              });
            },
          })
        : null,
    ]);

    const patternRow = el(
      'div',
      {
        className: 'ui-zither__pattern',
        dataset: { testid: 'zither-pattern' },
      },
      [
        el('span', { className: 'ui-cult__section-label', text: '曲谱四拍' }),
        el(
          'div',
          { className: 'ui-zither__beats' },
          pattern.map((noteIdx, bi) => {
            const noteChar = ZITHER_NOTE_NAMES[noteIdx] || '宫';
            const isHit = z.finished || bi < entered.length;
            const isCur = !z.finished && bi === entered.length;
            return el(
              'span',
              {
                className: `ui-zither__beat${isHit ? ' ui-zither__beat--hit' : ''}${isCur ? ' ui-zither__beat--cur' : ''}`,
              },
              [
                el('span', { className: 'ui-zither__beat-note', text: noteChar }),
                el('span', { className: 'ui-zither__beat-key', text: String(noteIdx + 1) }),
              ],
            );
          }),
        ),
      ],
    );

    const stringsArea = z.finished
      ? el('div', { className: 'ui-debate__finish' }, [
          el('span', { className: 'ui-seal', text: '琴心相印' }),
          el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--primary',
            dataset: { uiRole: 'label' },
            text: '收起',
            onClick: closePanel,
          }),
        ])
      : el(
          'div',
          { className: 'ui-zither__strings' },
          ZITHER_NOTE_NAMES.map((noteName, idx) =>
            el(
              'button',
              {
                type: 'button',
                className: 'ui-zither__string-btn',
                dataset: { testid: `zither-note-${idx}` },
                onClick: () => {
                  if (typeof bridge?.playZitherNote === 'function') {
                    bridge.playZitherNote(idx);
                  } else {
                    bridge?.playUiClick?.();
                  }
                  store.dispatch({ type: 'ZITHER_NOTE', noteIndex: idx });
                },
              },
              [
                el('kbd', { className: 'ui-kbd', text: String(idx + 1) }),
                el('span', {
                  className: 'ui-zither__string-name',
                  dataset: { uiRole: 'label' },
                  text: noteName,
                }),
                el('span', { className: 'ui-zither__silk', 'aria-hidden': 'true' }),
                el('span', {
                  className: 'ui-zither__string-sub',
                  dataset: { uiRole: 'sublabel' },
                  text: ZITHER_STRING_SUBS[idx],
                }),
              ],
            ),
          ),
        );

    const body = el('div', { className: 'ui-zither__body' }, [
      cueBox,
      patternRow,
      stringsArea,
    ]);
    panel.append(head, body);
    return panel;
  }

  // ── 5. Aptitude Panel (`panel-aptitude`) ────────────────────────────────
  function renderAptitudePanel(state) {
    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-apt-panel',
      dataset: { testid: 'panel-aptitude' },
      role: 'dialog',
      'aria-label': '灵根资质',
    });

    renderAptitudeMatrix({
      container: panel,
      aptitude: state.hero?.aptitude || state.draft?.aptitude,
      uiState: local,
      onUiChange: forceRerender,
      onClose: closePanel,
      playClick: () => bridge?.playUiClick?.(),
      title: '灵根资质',
    });
    return panel;
  }

  // ── 6. Pause Panel (`panel-pause`) ──────────────────────────────────────
  function renderPause(state) {
    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-pause',
      dataset: { testid: 'panel-pause' },
      role: 'dialog',
      'aria-label': '暂歇',
    });

    const head = el('div', { className: 'ui-panel__head' }, [
      el('h2', { className: 'ui-panel__title', text: '暂歇片刻' }),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        text: '收起',
        onClick: closePanel,
      }),
    ]);

    const list = el('div', { className: 'ui-pause__list' }, [
      el('button', {
        type: 'button',
        className: 'ui-btn ui-btn--primary',
        dataset: { testid: 'pause-resume', uiRole: 'label' },
        text: '继续',
        onClick: closePanel,
      }),
      el('button', {
        type: 'button',
        className: 'ui-btn',
        dataset: { testid: 'pause-save', uiRole: 'label' },
        disabled: state.storageAvailable === false,
        text: '保存进度',
        onClick: () => {
          bridge?.playUiClick?.();
          store.dispatch({ type: 'MANUAL_SAVE' });
        },
      }),
      el('button', {
        type: 'button',
        className: 'ui-btn',
        dataset: { testid: 'pause-load', uiRole: 'label' },
        text: '读取存档',
        onClick: () => {
          bridge?.playUiClick?.();
          store.dispatch({ type: 'OPEN_PANEL', panel: 'saves' });
        },
      }),
      el('button', {
        type: 'button',
        className: 'ui-btn',
        dataset: { testid: 'pause-settings', uiRole: 'label' },
        text: '游戏设置',
        onClick: () => {
          bridge?.playUiClick?.();
          store.dispatch({ type: 'OPEN_PANEL', panel: 'settings' });
        },
      }),
      el('button', {
        type: 'button',
        className: 'ui-btn ui-btn--ghost',
        dataset: { testid: 'pause-main-menu', uiRole: 'label' },
        text: '回主菜单',
        onClick: () => {
          bridge?.playUiClick?.();
          store.dispatch({ type: 'BACK_TO_MENU' });
        },
      }),
    ]);

    panel.append(head, list);
    return panel;
  }

  // ── 7. Save / Load Panel (`panel-saves`) ────────────────────────────────
  function renderSaves(state) {
    const slots = typeof bridge?.saveSlots === 'function' ? bridge.saveSlots() || [] : [];
    const inPlay = state.screen === 'play' && Boolean(state.hero);

    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-saves',
      dataset: { testid: 'panel-saves' },
      role: 'dialog',
      'aria-label': '存档名册',
    });

    const headActions = [];
    if (inPlay && state.storageAvailable !== false) {
      headActions.push(
        el('button', {
          type: 'button',
          className: 'ui-btn ui-btn--jade',
          dataset: { uiRole: 'label' },
          text: '另存新档',
          onClick: () => {
            bridge?.playUiClick?.();
            store.dispatch({ type: 'MANUAL_SAVE', slotId: `slot-${Date.now()}` });
            forceRerender();
          },
        }),
      );
    }
    headActions.push(
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        text: '收起',
        onClick: closePanel,
      }),
    );

    const head = el('div', { className: 'ui-panel__head' }, [
      el('h2', { className: 'ui-panel__title', text: '存档名册' }),
      el('div', { style: { display: 'flex', gap: '6px' } }, headActions),
    ]);

    const body = el('div', { className: 'ui-saves__body' });

    if (slots.length === 0) {
      body.appendChild(
        el('div', { className: 'ui-bag__empty', text: '暂未存有行止记录' }),
      );
    } else {
      for (const slot of slots) {
        const sceneTitle = slot.sceneName || SCENE_NAMES[slot.scene] || '城中庭院';
        const subParts = [sceneTitle];
        if (slot.clockLabel) subParts.push(slot.clockLabel);
        if (slot.realmName) subParts.push(slot.realmName);
        if (slot.artName) subParts.push(slot.artName);
        if (slot.label) subParts.push(slot.label);
        const timeStr = formatTimestamp(slot.updatedAt);
        if (timeStr) subParts.push(timeStr);

        const actions = [
          el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--primary',
            dataset: { uiRole: 'label' },
            text: '读取',
            onClick: () => {
              bridge?.playUiClick?.();
              store.dispatch({ type: 'LOAD_SAVE', slotId: slot.slotId });
            },
          }),
        ];

        if (inPlay && state.storageAvailable !== false) {
          actions.push(
            el('button', {
              type: 'button',
              className: 'ui-btn',
              dataset: { uiRole: 'label' },
              text: '覆盖',
              onClick: () => {
                bridge?.playUiClick?.();
                store.dispatch({ type: 'MANUAL_SAVE', slotId: slot.slotId });
                forceRerender();
              },
            }),
          );
        }

        actions.push(
          el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--ghost',
            dataset: { testid: `save-delete-${slot.slotId}`, uiRole: 'label' },
            text: '删去',
            onClick: () => {
              bridge?.playUiClick?.();
              store.dispatch({ type: 'DELETE_SAVE', slotId: slot.slotId });
              forceRerender();
            },
          }),
        );

        body.appendChild(
          el(
            'div',
            {
              className: 'ui-saves__card',
              dataset: { testid: `save-slot-${slot.slotId}` },
            },
            [
              el('div', { className: 'ui-saves__info' }, [
                el('div', { className: 'ui-saves__title' }, [
                  el('span', { text: formatShortLabel(slot.name || '无名', 6) }),
                  el('span', {
                    className: 'ui-tag',
                    text: slot.gender === 'female' ? '女' : '男',
                  }),
                ]),
                el('span', { className: 'ui-saves__sub', text: subParts.join(' · ') }),
              ]),
              el('div', { className: 'ui-saves__actions' }, actions),
            ],
          ),
        );
      }
    }

    panel.append(head, body);
    return panel;
  }

  // ── 8. Settings Panel (`panel-settings`) ────────────────────────────────
  function renderSettings(state) {
    const settings = state.settings || {
      sound: true,
      volume: 0.7,
      reducedMotion: false,
      combatHints: true,
    };

    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-settings',
      dataset: { testid: 'panel-settings' },
      role: 'dialog',
      'aria-label': '游戏设置',
    });

    const head = el('div', { className: 'ui-panel__head' }, [
      el('h2', { className: 'ui-panel__title', text: '游戏设置' }),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        text: '收起',
        onClick: closePanel,
      }),
    ]);

    const volSlider = el('input', {
      type: 'range',
      className: 'ui-settings__slider',
      min: '0',
      max: '100',
      value: String(Math.round((settings.volume ?? 0.7) * 100)),
      'aria-label': '音量大小',
    });
    volSlider.addEventListener('input', () => {
      store.dispatch({
        type: 'UPDATE_SETTINGS',
        volume: Number(volSlider.value) / 100,
      });
    });

    const isChallenge = settings.difficulty === 'challenge';

    const body = el('div', { className: 'ui-settings__body' }, [
      el('div', { className: 'ui-settings__row' }, [
        el('span', { className: 'ui-settings__label', text: '声效开关' }),
        el('button', {
          type: 'button',
          className: settings.sound ? 'ui-btn ui-btn--jade' : 'ui-btn ui-btn--ghost',
          dataset: { testid: 'setting-sound', uiRole: 'label' },
          'aria-pressed': String(Boolean(settings.sound)),
          text: settings.sound ? '已开启' : '已静音',
          onClick: () => {
            bridge?.playUiClick?.();
            store.dispatch({ type: 'UPDATE_SETTINGS', sound: !settings.sound });
          },
        }),
      ]),
      el('div', { className: 'ui-settings__row' }, [
        el('span', { className: 'ui-settings__label', text: '声量强弱' }),
        volSlider,
      ]),
      el('div', { className: 'ui-settings__row' }, [
        el('span', { className: 'ui-settings__label', text: '减弱动效' }),
        el('button', {
          type: 'button',
          className: settings.reducedMotion ? 'ui-btn ui-btn--jade' : 'ui-btn ui-btn--ghost',
          dataset: { testid: 'setting-reduced-motion', uiRole: 'label' },
          'aria-pressed': String(Boolean(settings.reducedMotion)),
          text: settings.reducedMotion ? '已减弱' : '常势',
          onClick: () => {
            bridge?.playUiClick?.();
            store.dispatch({
              type: 'UPDATE_SETTINGS',
              reducedMotion: !settings.reducedMotion,
            });
          },
        }),
      ]),
      el('div', { className: 'ui-settings__row' }, [
        el('span', { className: 'ui-settings__label', text: '斗法提示' }),
        el('button', {
          type: 'button',
          className: settings.combatHints ? 'ui-btn ui-btn--jade' : 'ui-btn ui-btn--ghost',
          dataset: { testid: 'setting-combat-hints', uiRole: 'label' },
          'aria-pressed': String(Boolean(settings.combatHints)),
          text: settings.combatHints ? '显示' : '关闭',
          onClick: () => {
            bridge?.playUiClick?.();
            store.dispatch({
              type: 'UPDATE_SETTINGS',
              combatHints: !settings.combatHints,
            });
          },
        }),
      ]),
      el('div', { className: 'ui-settings__row' }, [
        el('span', { className: 'ui-settings__label', text: '问道险途' }),
        el('button', {
          type: 'button',
          className: isChallenge ? 'ui-btn ui-btn--primary' : 'ui-btn ui-btn--ghost',
          dataset: { testid: 'settings-difficulty-toggle', uiRole: 'label' },
          'aria-pressed': String(isChallenge),
          text: isChallenge ? '问道险途' : '常势',
          onClick: () => {
            bridge?.playUiClick?.();
            store.dispatch({
              type: 'UPDATE_SETTINGS',
              difficulty: isChallenge ? 'normal' : 'challenge',
            });
          },
        }),
      ]),
      el(
        'div',
        {
          className: 'ui-settings__controls',
          dataset: { testid: 'settings-controls' },
        },
        [
          el('span', { className: 'ui-cult__section-label', text: '操作键位' }),
          el('div', { className: 'ui-settings__ctrl-grid' }, [
            ['WASD', '行走移动'],
            ['E', '交谈交互'],
            ['1-3', '施展术法'],
            ['4', '催动灵符'],
            ['Shift', '踏影闪避'],
            ['Q', '同道助战'],
            ['Tab', '锁定目标'],
            ['M/C/B/J', '快捷面板'],
          ].map(([k, desc]) =>
            el('div', { className: 'ui-settings__ctrl-item' }, [
              el('kbd', { className: 'ui-kbd', text: k }),
              el('span', { className: 'ui-settings__ctrl-desc', text: desc }),
            ]),
          )),
        ],
      ),
    ]);

    panel.append(head, body);
    return panel;
  }

  // The field notice is hidden under a panel. Report the actual change in the
  // practice detail slot, including on the extra render after a mouse strike.
  function syncPracticeFeedback(panel, state) {
    const detail = panel.querySelector('.ui-cult__detail');
    if (!detail || !state.hero || !state.cultivation) {
      local.practice = null;
      return;
    }
    const { cultivation: cult, hero, clock } = state;
    const previous = local.practice;
    const trial = panel.querySelector('.ui-cult__trial');
    const place = SCENE_NAMES[state.story.scene] || '此地';
    const ready = canAttemptBreakthrough(cult);
    let text = previous?.text || detail.textContent;
    if (trial) {
      text = '入青区点凝气或按空格，金区更佳。';
    } else if (previous?.trial) {
      const lostHp = previous.hp - hero.hp;
      const lostXp = previous.cult.xp - cult.xp;
      text = cult.realm === previous.cult.realm && lostXp > 0
        ? `错过青区，破境未成。${lostHp > 0 ? `气血−${lostHp}，` : ''}灵元−${lostXp}。`
        : state.notice?.text || detail.textContent;
    } else if (previous && cult.meditationCount > previous.cult.meditationCount) {
      const gain = cult.xp - previous.cult.xp;
      text = `${place} ${formatClockLabel(clock)}，耗一时段得${gain}灵元${ready ? '，可破境' : ''}。`;
    } else if (!previous && (ready || cult.realm >= 3)) {
      text = `${ready ? '灵元已满，可破境' : '已至三层'}。${place}吐纳耗一时段。`;
    }
    local.practice = { cult, hp: hero.hp, trial: Boolean(trial), text };
    detail.setAttribute('aria-live', 'polite');
    detail.style.textWrap = 'balance';
    const restore = () => { detail.textContent = formatDetail(text, 25); };
    restore();
    // Hovering a heart method borrows this line. Restore it on return.
    for (const controls of panel.querySelectorAll('.ui-cult__actions, .ui-cult__trial')) {
      controls.addEventListener('pointerenter', restore);
      controls.addEventListener('focusin', restore);
    }
  }

  function computePanelSignature(state) {
    const p = state.openPanel;
    if (!p) return 'none';
    if (p === 'worldmap') return `worldmap|${worldmapView.getSignature(state)}`;
    if (p === 'cultivation') return `cultivation|${cultivationView.getSignature(state)}`;
    if (p === 'shop') {
      const stones = countBagStones(state);
      return `shop|${state.activeShopId || ''}|${local.shopSelectedId || ''}|${stones}|${state.revision || 0}`;
    }
    if (p === 'forge') {
      const items = Array.isArray(state.inventory?.items)
        ? state.inventory.items.map((i) => `${i.uid}:${i.def}:${i.qty}:${i.place}:${i.temperLevel || 0}`).join(',')
        : '';
      return `forge|${local.forgeSelectedUid || ''}|${items}`;
    }
    if (p === 'bounty') {
      return `bounty|${local.bountySelectedId || ''}|${JSON.stringify(state.story?.bounties || {})}|${state.revision || 0}`;
    }
    if (p === 'debate') {
      return `debate|${JSON.stringify(state.debate || {})}`;
    }
    if (p === 'zither') {
      return `zither|${JSON.stringify(state.zither || {})}`;
    }
    if (p === 'folio') {
      return `folio|${local.folioArtId || ''}|${state.story?.lesson?.chosenArtId || ''}|${state.loadout?.discount || 0}|${state.hero?.aptitude?.seed || 0}`;
    }
    if (p === 'bag') {
      const items = Array.isArray(state.inventory?.items)
        ? state.inventory.items
        : Array.isArray(state.inventory)
          ? state.inventory
          : [];
      const itemSig = items.map((i) => `${i.uid}:${i.def}:${i.qty}:${i.place}:${i.temperLevel || 0}`).join(',');
      return `bag|${state.bagTab}|${local.bagFilter}|${local.bagSelectedUid || ''}|${local.bagSelectedSlot || ''}|${state.story?.scene}|${Boolean(state.combat?.active)}|${state.loadout?.robe}|${state.loadout?.heart}|${state.cultivation?.equippedTalisman || ''}|${itemSig}`;
    }
    if (p === 'journal') {
      const ag = (state.journal?.agreements || []).map((a) => `${a.id}:${a.tag}:${a.nextStep}`).join(',');
      const rc = (state.journal?.records || []).map((r) => `${r.id}:${r.tag}`).join(',');
      const metCount = Array.isArray(state.story?.metNpcs) ? state.story.metNpcs.length : 0;
      const compSig = `${state.cultivation?.activeCompanion || ''}:${(state.cultivation?.unlockedCompanions || []).join(',')}`;
      const sealSig = Array.isArray(state.seals) ? state.seals.join(',') : '';
      return `journal|${local.journalTab}|${local.journalSelectedId || ''}|${state.journal?.trackedId || ''}|${ag}|${rc}|${metCount}|${compSig}|${sealSig}|${state.revision || 0}`;
    }
    if (p === 'aptitude') {
      return `apt|${local.aptShelf}|${local.aptIndex}|${state.hero?.aptitude?.seed || state.draft?.aptitude?.seed || 0}`;
    }
    if (p === 'settings') {
      const s = state.settings || {};
      return `settings|${s.sound}|${Math.round((s.volume ?? 0.7) * 100)}|${s.reducedMotion}|${s.combatHints}|${s.difficulty || 'normal'}`;
    }
    if (p === 'saves') {
      const slots = typeof bridge?.saveSlots === 'function' ? bridge.saveSlots() || [] : [];
      return `saves|${state.screen}|${slots.map((s) => `${s.slotId}:${s.updatedAt}:${s.scene}`).join(',')}`;
    }
    return `${p}|${state.screen}|${state.storageAvailable}`;
  }

  function update(state) {
    const openPanel = state.openPanel;
    if (openPanel !== local.lastOpenPanel) {
      if (local.lastOpenPanel === 'cultivation') {
        cultivationView.onCloseCleanup();
      }
      if (openPanel === 'folio') {
        local.folioArtId = null;
      }
      if (openPanel === 'bag') {
        local.bagSelectedSlot = null;
        const lesson = state.story?.lesson;
        const freshBook = lesson?.bookUid && !lesson.learnedArtId &&
          state.inventory.items.find(item => item.uid === lesson.bookUid);
        if (freshBook && !local.bagJumpDef && freshBook.place === state.bagTab) {
          local.bagFilter = 'all';
          local.bagSelectedUid = freshBook.uid;
        }
      }
      if (openPanel === 'worldmap') {
        worldmapView.reset(state.story?.scene);
      }
      if (openPanel === 'cultivation') {
        local.practice = null;
        cultivationView.onOpen(state);
      }
      if (openPanel === 'shop') {
        local.shopSelectedId = null;
      }
      local.lastOpenPanel = openPanel;
      local.lastSig = '';
    }

    const canShow =
      Boolean(openPanel) &&
      (state.screen === 'play' ||
        (state.screen === 'menu' && (openPanel === 'saves' || openPanel === 'settings')));

    layer.hidden = !canShow;
    if (!canShow) {
      if (layer.childElementCount > 0) layer.textContent = '';
      local.lastSig = '';
      return;
    }

    const sig = computePanelSignature(state);
    if (sig === local.lastSig) return;
    local.lastSig = sig;

    layer.textContent = '';
    let node = null;
    if (openPanel === 'worldmap') {
      node = worldmapView.render(state, { onClose: closePanel, onRerender: forceRerender });
    } else if (openPanel === 'cultivation') {
      node = cultivationView.render(state, { onClose: closePanel, onRerender: forceRerender });
      syncPracticeFeedback(node, state);
    } else if (openPanel === 'shop') {
      node = renderShop(state);
    } else if (openPanel === 'forge') {
      node = renderForge(state);
    } else if (openPanel === 'bounty') {
      node = renderBounty(state);
    } else if (openPanel === 'debate') {
      node = renderDebate(state);
    } else if (openPanel === 'zither') {
      node = renderZither(state);
    } else if (openPanel === 'folio') {
      node = renderFolio(state);
    } else if (openPanel === 'bag') {
      node = renderBag(state);
    } else if (openPanel === 'journal') {
      node = renderJournal(state);
    } else if (openPanel === 'aptitude') {
      node = renderAptitudePanel(state);
    } else if (openPanel === 'pause') {
      node = renderPause(state);
    } else if (openPanel === 'saves') {
      node = renderSaves(state);
    } else if (openPanel === 'settings') {
      node = renderSettings(state);
    }

    if (node) layer.appendChild(node);
  }

  function handleKeyDown(e) {
    const state = store.getState();
    if (state?.openPanel === 'cultivation') {
      return cultivationView.handleKeyDown(e);
    }
    if (state?.openPanel === 'debate' && state.debate && !state.debate.finished) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false;
      const moveMap = { '1': 'attack', '2': 'defend', '3': 'flow' };
      const move = moveMap[e.key];
      if (!move) return false;
      e.preventDefault();
      bridge?.playUiClick?.();
      store.dispatch({ type: 'DEBATE_MOVE', move });
      return true;
    }
    if (state?.openPanel === 'zither' && state.zither && !state.zither.finished) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false;
      const idx = ['1', '2', '3', '4', '5'].indexOf(e.key);
      if (idx < 0) return false;
      e.preventDefault();
      if (typeof bridge?.playZitherNote === 'function') {
        bridge.playZitherNote(idx);
      } else {
        bridge?.playUiClick?.();
      }
      store.dispatch({ type: 'ZITHER_NOTE', noteIndex: idx });
      return true;
    }
    return false;
  }

  function destroy() {
    cultivationView.onCloseCleanup();
  }

  return { root: layer, update, handleKeyDown, destroy };
}
