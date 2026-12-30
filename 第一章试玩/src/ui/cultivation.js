import { RECIPES, canCraftRecipe } from '../core/crafting.js';
import {
  HEART_METHODS,
  canAttemptBreakthrough,
  getMasteryInfo,
  getMeditationGain,
  getRealmInfo,
} from '../core/cultivation.js';
import { countItem } from '../core/inventory.js';
import {
  clamp,
  createSpriteIcon,
  el,
  formatDetail,
  formatShortLabel,
  getArtById,
  getItemDef,
} from './helpers.js';

const TALISMAN_DEFS = ['ward_talisman', 'thunder_talisman'];

function getHeartMethodsList(bridge) {
  if (typeof bridge?.getHeartMethods === 'function') {
    const list = bridge.getHeartMethods();
    if (Array.isArray(list) && list.length > 0) return list;
  }
  return HEART_METHODS;
}

function countBagDef(state, def) {
  const items = Array.isArray(state.inventory?.items) ? state.inventory.items : [];
  return items.reduce((sum, it) => (it.place === 'bag' && it.def === def ? sum + it.qty : sum), 0);
}

function getRecipesList(bridge) {
  if (typeof bridge?.getRecipes === 'function') {
    const r = bridge.getRecipes();
    if (Array.isArray(r) && r.length > 0) return r;
  }
  return RECIPES;
}

function normalizeIngredients(recipe) {
  if (Array.isArray(recipe.ingredients)) return recipe.ingredients;
  if (recipe.inputs && typeof recipe.inputs === 'object') {
    return Object.entries(recipe.inputs).map(([def, qty]) => ({ def, qty }));
  }
  return [];
}

function isRecipeReady(state, recipe) {
  if (state.inventory && typeof canCraftRecipe === 'function') {
    return canCraftRecipe(state.inventory, recipe.id);
  }
  return normalizeIngredients(recipe).every((ing) => countBagDef(state, ing.def) >= ing.qty);
}

function isGearAlreadyOwned(state, recipe) {
  return (
    recipe.kind === 'gear' &&
    Boolean(state.inventory) &&
    countItem(state.inventory, recipe.outputDef, 'all') > 0
  );
}

/**
 * Maps linear position p in [0, 1] to centered focus/heat score in [0, 1]
 * where p = 0.5 yields 1.0 (perfect gold bullseye) and edges yield 0.0.
 */
function positionToScore(pos) {
  return clamp(1 - Math.abs(pos - 0.5) * 2, 0, 1);
}

export function createCultivationView({ store, bridge }) {
  const local = {
    tab: 'practice', // 'practice' | 'craft'
    selectedArtSlot: 0,
    selectedRecipeId: 'craft-elixir',
    inspectedHeartId: null,
    // Interactive Breakthrough Trial state
    trialActive: false,
    trialPos: 0.5,
    trialDir: 1,
    // Interactive Craft Fire-Control state
    craftActive: false,
    craftPos: 0.5,
    craftDir: 1,
    lastCraftFeedback: '',
    // Animation loop
    rafId: 0,
    lastTick: 0,
    cursorEl: null,
    fireCursorEl: null,
  };

  function stopAnim() {
    if (local.rafId) {
      cancelAnimationFrame(local.rafId);
      local.rafId = 0;
    }
    local.lastTick = 0;
  }

  function startAnim(reducedMotion) {
    stopAnim();
    if (reducedMotion) {
      // Calm accessible sweet-spot placement when reduced motion is enabled
      if (local.trialActive) {
        local.trialPos = 0.5;
        syncCursorDom();
      }
      if (local.craftActive) {
        local.craftPos = 0.5;
        syncCursorDom();
      }
      return;
    }
    if (!local.trialActive && !local.craftActive) return;

    function tick(now) {
      if (!local.trialActive && !local.craftActive) {
        stopAnim();
        return;
      }
      const dt = local.lastTick ? Math.min(0.05, (now - local.lastTick) / 1000) : 0.016;
      local.lastTick = now;

      if (local.trialActive) {
        local.trialPos += local.trialDir * dt * 0.92;
        if (local.trialPos >= 1) {
          local.trialPos = 1;
          local.trialDir = -1;
        } else if (local.trialPos <= 0) {
          local.trialPos = 0;
          local.trialDir = 1;
        }
      }

      if (local.craftActive) {
        local.craftPos += local.craftDir * dt * 1.04;
        if (local.craftPos >= 1) {
          local.craftPos = 1;
          local.craftDir = -1;
        } else if (local.craftPos <= 0) {
          local.craftPos = 0;
          local.craftDir = 1;
        }
      }

      syncCursorDom();
      local.rafId = requestAnimationFrame(tick);
    }

    local.rafId = requestAnimationFrame(tick);
  }

  function syncCursorDom() {
    if (local.cursorEl && local.cursorEl.isConnected) {
      const score = positionToScore(local.trialPos);
      local.cursorEl.style.left = `${(local.trialPos * 100).toFixed(1)}%`;
      local.cursorEl.dataset.score = score.toFixed(3);
    }
    if (local.fireCursorEl && local.fireCursorEl.isConnected) {
      const score = positionToScore(local.craftPos);
      local.fireCursorEl.style.left = `${(local.craftPos * 100).toFixed(1)}%`;
      local.fireCursorEl.dataset.heatScore = score.toFixed(3);
    }
  }

  function renderPracticeTab(state, { onRerender }) {
    const cult = state.cultivation || {
      realm: 1,
      xp: 0,
      calmBonus: false,
      learnedArts: state.story?.lesson?.learnedArtId ? [state.story.lesson.learnedArtId] : [],
      equippedArts: [state.story?.lesson?.learnedArtId || null, null, null],
      activeSlot: 0,
      artMastery: {},
      equippedTalisman: 'ward_talisman',
    };

    const realmInfo = getRealmInfo(cult.realm);
    const isMaxRealm = cult.realm >= 3 || realmInfo.needXp <= 0;
    const needXp = Math.max(1, realmInfo.needXp || 1);
    const xpRatio = isMaxRealm ? 1 : clamp((cult.xp || 0) / needXp, 0, 1);
    const canBreak = canAttemptBreakthrough(cult);
    const inCombat = Boolean(state.combat?.active);

    const medInfo =
      typeof bridge?.getMeditationGain === 'function'
        ? bridge.getMeditationGain(state.story?.scene || 'courtyard')
        : getMeditationGain(
            state.story?.scene || 'courtyard',
            state.hero?.aptitude,
            cult,
            state.clock,
          );
    const effPct = typeof medInfo?.efficiencyPct === 'number' ? medInfo.efficiencyPct : 100;
    const medDetail = formatDetail(
      canBreak
        ? '灵元圆满，可启冲关破境。'
        : isMaxRealm
          ? '炼气三层圆满，可专精三门术法。'
          : medInfo?.detail || '吐纳一息耗一时段，稳步增进灵元。',
      25,
    );

    // Left column: Realm, XP, Meditate & Interactive Breakthrough Trial
    const xpFill = el('div', {
      className: 'ui-bar__fill',
      style: { transform: `scaleX(${xpRatio})` },
    });
    const xpBar = el(
      'div',
      {
        className: 'ui-bar ui-bar--qi ui-cult__xp-bar',
        dataset: { testid: 'cultivation-xp-bar' },
        role: 'progressbar',
        'aria-label': '修行灵元',
        'aria-valuemin': '0',
        'aria-valuemax': String(isMaxRealm ? 100 : realmInfo.needXp),
        'aria-valuenow': String(isMaxRealm ? 100 : Math.floor(cult.xp || 0)),
      },
      [
        xpFill,
        el('span', {
          className: 'ui-bar__label',
          text: isMaxRealm ? '灵元圆满' : `灵元 ${Math.floor(cult.xp || 0)}/${realmInfo.needXp}`,
        }),
      ],
    );

    const unlockedHearts = new Set(
      Array.isArray(cult.unlockedHeartMethods) ? cult.unlockedHeartMethods : [],
    );
    const equippedHeartId = cult.equippedHeartMethod || null;
    const heartMethods = getHeartMethodsList(bridge);
    const inspectedHeart = local.inspectedHeartId
      ? heartMethods.find((h) => h.id === local.inspectedHeartId) || null
      : null;

    const detailEl = el('p', {
      className: 'ui-cult__detail',
      dataset: { uiRole: 'detail' },
      text: inspectedHeart
        ? formatDetail(
            unlockedHearts.has(inspectedHeart.id)
              ? inspectedHeart.note
              : `未得·${inspectedHeart.note}`,
            25,
          )
        : medDetail,
    });

    const heartListEl = el(
      'div',
      { className: 'ui-cult__heart-list' },
      heartMethods.map((hm) => {
        const isUnlocked = unlockedHearts.has(hm.id);
        const isEquipped = equippedHeartId === hm.id;
        const previewNote = () => {
          local.inspectedHeartId = hm.id;
          detailEl.textContent = formatDetail(
            isUnlocked ? hm.note : `未得·${hm.note}`,
            25,
          );
        };
        return el(
          'button',
          {
            type: 'button',
            className: `ui-cult__heart-btn${!isUnlocked ? ' ui-cult__heart-btn--locked' : ''}`,
            dataset: { testid: `cultivation-heart-${hm.id}` },
            'aria-pressed': String(isEquipped),
            'aria-disabled': String(!isUnlocked || inCombat),
            onFocus: previewNote,
            onMouseenter: previewNote,
            onClick: () => {
              bridge?.playUiClick?.();
              previewNote();
              if (!isUnlocked || inCombat) return;
              store.dispatch({ type: 'EQUIP_HEART_METHOD', heartMethodId: hm.id });
            },
          },
          [
            el('span', {
              className: 'ui-cult__heart-name',
              dataset: { uiRole: 'label' },
              text: formatShortLabel(hm.name, 6),
            }),
            el('span', {
              className: `ui-tag${isEquipped ? ' ui-tag--jade' : ''}`,
              dataset: { uiRole: 'tag' },
              text: isEquipped ? '已御' : isUnlocked ? formatShortLabel(hm.tag || '心法', 4) : '未得',
            }),
          ],
        );
      }),
    );

    const leftChildren = [
      el('div', { className: 'ui-cult__realm-head' }, [
        el('span', {
          className: 'ui-cult__realm-name',
          dataset: { testid: 'cultivation-realm-label', uiRole: 'tag' },
          text: realmInfo.name,
        }),
        el('span', { className: 'ui-hud__meta-chips' }, [
          effPct < 100
            ? el('span', {
                className: 'ui-tag ui-tag--cinnabar',
                dataset: { uiRole: 'tag' },
                text: `效${effPct}%`,
              })
            : null,
          cult.calmBonus
            ? el('span', { className: 'ui-tag ui-tag--jade', dataset: { uiRole: 'tag' }, text: '清心宁神' })
            : el('span', { className: 'ui-tag', dataset: { uiRole: 'sublabel' }, text: `威×${realmInfo.dmgMult}` }),
        ]),
      ]),
      xpBar,
      detailEl,
      el('div', { className: 'ui-cult__actions' }, [
        el('button', {
          type: 'button',
          className: 'ui-btn ui-btn--jade',
          dataset: { testid: 'cultivation-meditate-btn', uiRole: 'label' },
          disabled: inCombat || local.trialActive,
          text: '吐纳一息',
          onClick: () => {
            bridge?.playUiClick?.();
            local.inspectedHeartId = null;
            store.dispatch({ type: 'MEDITATE', sceneId: state.story?.scene });
          },
        }),
        el('button', {
          type: 'button',
          className: 'ui-btn ui-btn--primary',
          dataset: { testid: 'cultivation-breakthrough-btn', uiRole: 'label' },
          disabled: inCombat || !canBreak || local.trialActive,
          text: isMaxRealm ? '已至三层' : '冲关破境',
          onClick: () => {
            bridge?.playUiClick?.();
            local.inspectedHeartId = null;
            local.trialActive = true;
            local.trialPos = 0.5;
            local.trialDir = 1;
            onRerender();
            startAnim(Boolean(state.settings?.reducedMotion));
          },
        }),
      ]),
      el('div', { className: 'ui-cult__hearts' }, [
        el('span', { className: 'ui-cult__section-label', text: '被动心法' }),
        heartListEl,
      ]),
    ];

    if (local.trialActive && canBreak) {
      const sweetWidth = cult.calmBonus ? 32 : 22;
      const steadyWidth = cult.calmBonus ? 70 : 55;
      const cursor = el('span', {
        className: 'ui-gauge__cursor',
        dataset: {
          testid: 'breakthrough-cursor',
          score: positionToScore(local.trialPos).toFixed(3),
        },
        style: { left: `${(local.trialPos * 100).toFixed(1)}%` },
      });
      local.cursorEl = cursor;

      leftChildren.push(
        el(
          'div',
          {
            className: 'ui-cult__trial',
            dataset: { testid: 'breakthrough-trial' },
          },
          [
            el('div', { className: 'ui-gauge__track' }, [
              el('span', {
                className: 'ui-gauge__zone ui-gauge__zone--steady',
                style: { width: `${steadyWidth}%` },
              }),
              el('span', {
                className: 'ui-gauge__zone ui-gauge__zone--perfect',
                style: { width: `${sweetWidth}%` },
              }),
              cursor,
            ]),
            el('div', { className: 'ui-cult__trial-row' }, [
              el('span', { className: 'ui-cult__trial-hint', text: '金区凝气破关' }),
              el('button', {
                type: 'button',
                className: 'ui-btn ui-btn--primary',
                dataset: { testid: 'breakthrough-strike-btn', uiRole: 'label' },
                text: '凝气破关',
                onClick: () => {
                  bridge?.playUiClick?.();
                  const score = Number(
                    (local.cursorEl?.dataset?.score ?? positionToScore(local.trialPos)),
                  );
                  local.trialActive = false;
                  stopAnim();
                  store.dispatch({ type: 'ATTEMPT_BREAKTHROUGH', focusScore: score });
                  onRerender();
                },
              }),
            ]),
          ],
        ),
      );
    } else {
      local.cursorEl = null;
    }

    const leftCol = el('div', { className: 'ui-cult__left' }, leftChildren);

    // Right column: 3 Art Slots + Learned Arts + Slot-4 Talisman
    const equipped = Array.isArray(cult.equippedArts) ? cult.equippedArts : [null, null, null];
    const learned = Array.isArray(cult.learnedArts) ? cult.learnedArts : [];
    const masteryMap = cult.artMastery || {};

    const slotRow = el(
      'div',
      { className: 'ui-cult__slot-row' },
      [0, 1, 2].map((slotIdx) => {
        const artId = equipped[slotIdx] || null;
        const art = artId ? getArtById(artId) : null;
        const m = artId ? getMasteryInfo(cult, artId) : null;
        const isSel = local.selectedArtSlot === slotIdx;
        return el(
          'button',
          {
            type: 'button',
            className: 'ui-cult__art-slot',
            dataset: { testid: `cultivation-art-slot-${slotIdx}` },
            'aria-pressed': String(isSel),
            onClick: () => {
              bridge?.playUiClick?.();
              local.selectedArtSlot = slotIdx;
              store.dispatch({ type: 'SET_ACTIVE_ART_SLOT', slotIndex: slotIdx });
              onRerender();
            },
          },
          [
            el('kbd', { className: 'ui-kbd', text: String(slotIdx + 1) }),
            art
              ? createSpriteIcon(bridge, 'art', art.id, art.tag, 24)
              : el('span', { className: 'ui-cult__empty-dot', text: '空' }),
            el('span', {
              className: 'ui-cult__slot-name',
              dataset: { uiRole: 'label' },
              text: art ? formatShortLabel(art.name, 6) : '空槽',
            }),
            m
              ? el('span', {
                  className: 'ui-tag',
                  dataset: { uiRole: 'tag' },
                  text: m.tag,
                })
              : null,
          ],
        );
      }),
    );

    const learnedGrid = el(
      'div',
      { className: 'ui-cult__learned-grid' },
      learned.length > 0
        ? learned.map((artId) => {
            const art = getArtById(artId);
            if (!art) return null;
            const m = getMasteryInfo(cult, artId);
            const eqIdx = equipped.indexOf(artId);
            return el(
              'button',
              {
                type: 'button',
                className: 'ui-cult__art-pick',
                dataset: { testid: `cultivation-art-pick-${artId}` },
                'aria-pressed': String(eqIdx >= 0),
                disabled: inCombat,
                onClick: () => {
                  bridge?.playUiClick?.();
                  store.dispatch({
                    type: 'EQUIP_ART_SLOT',
                    slotIndex: local.selectedArtSlot,
                    artId,
                  });
                },
              },
              [
                createSpriteIcon(bridge, 'art', art.id, art.tag, 26),
                el('span', { className: 'ui-cult__pick-meta' }, [
                  el('span', {
                    className: 'ui-cult__pick-name',
                    dataset: { uiRole: 'label' },
                    text: formatShortLabel(art.name, 6),
                  }),
                  el('span', {
                    className: 'ui-cult__pick-sub',
                    dataset: { uiRole: 'sublabel' },
                    text: `${m.tag}·${m.uses}次`,
                  }),
                ]),
                eqIdx >= 0
                  ? el('span', { className: 'ui-tag ui-tag--jade', text: `槽${eqIdx + 1}` })
                  : null,
              ],
            );
          })
        : [el('div', { className: 'ui-bag__empty', text: '尚未领悟术法' })],
    );

    const talismanRow = el(
      'div',
      { className: 'ui-cult__talisman-row' },
      [
        el('span', { className: 'ui-cult__section-label', text: '四号符槽' }),
        ...TALISMAN_DEFS.map((defKey) => {
          const def = getItemDef(defKey);
          const qty = countBagDef(state, defKey);
          const active = cult.equippedTalisman === defKey;
          return el(
            'button',
            {
              type: 'button',
              className: `ui-btn ui-cult__talisman-btn${active ? ' ui-btn--jade' : ' ui-btn--ghost'}`,
              'aria-pressed': String(active),
              onClick: () => {
                bridge?.playUiClick?.();
                store.dispatch({ type: 'SET_EQUIPPED_TALISMAN', def: defKey });
              },
            },
            [
              createSpriteIcon(bridge, 'item', defKey, '符', 20),
              el('span', { dataset: { uiRole: 'label' }, text: formatShortLabel(def.name, 6) }),
              el('span', { className: 'ui-tag', text: `×${qty}` }),
            ],
          );
        }),
      ],
    );

    const rightCol = el('div', { className: 'ui-cult__right' }, [
      el('span', { className: 'ui-cult__section-label', text: `术法装配（选槽 ${local.selectedArtSlot + 1}）` }),
      slotRow,
      el('span', { className: 'ui-cult__section-label', text: '已悟术法（点选装入）' }),
      learnedGrid,
      talismanRow,
    ]);

    return el('div', { className: 'ui-cult__body' }, [leftCol, rightCol]);
  }

  function renderCraftTab(state, { onRerender }) {
    const recipes = getRecipesList(bridge);
    const selected =
      recipes.find((r) => r.id === local.selectedRecipeId) || recipes[0] || null;
    if (selected) local.selectedRecipeId = selected.id;
    const inCombat = Boolean(state.combat?.active);

    const listCol = el(
      'div',
      { className: 'ui-craft__list' },
      recipes.map((recipe) => {
        const ownedGear = isGearAlreadyOwned(state, recipe);
        const ready = isRecipeReady(state, recipe);
        const isSel = selected?.id === recipe.id;
        return el(
          'button',
          {
            type: 'button',
            className: 'ui-craft__recipe-btn',
            dataset: { testid: `craft-recipe-${recipe.id}`, ready: String(ready) },
            'aria-pressed': String(isSel),
            onClick: () => {
              bridge?.playUiClick?.();
              local.selectedRecipeId = recipe.id;
              local.craftActive = false;
              stopAnim();
              onRerender();
            },
          },
          [
            createSpriteIcon(bridge, 'item', recipe.outputDef, recipe.label, 28),
            el('span', { className: 'ui-craft__recipe-text' }, [
              el('span', {
                className: 'ui-craft__recipe-name',
                dataset: { uiRole: 'label' },
                text: formatShortLabel(recipe.label || recipe.name, 6),
              }),
              el('span', {
                className: `ui-tag${ready ? ' ui-tag--jade' : ''}`,
                dataset: { uiRole: 'tag' },
                text: formatShortLabel(ownedGear ? '已有' : ready ? recipe.tag || '可炼' : '缺料', 4),
              }),
            ]),
          ],
        );
      }),
    );

    const detailCol = el('div', { className: 'ui-craft__detail' });
    if (selected) {
      const outDef = getItemDef(selected.outputDef);
      const ingredients = normalizeIngredients(selected);
      const canCraft = !inCombat && isRecipeReady(state, selected);

      const ingChips = ingredients.map((ing) => {
        const def = getItemDef(ing.def);
        const owned = countBagDef(state, ing.def);
        const ok = owned >= ing.qty;
        return el('span', {
          className: `ui-tag${ok ? ' ui-tag--jade' : ' ui-tag--cinnabar'}`,
          text: `${formatShortLabel(def.name, 6)} ${owned}/${ing.qty}`,
        });
      });

      const fireCursor = el('span', {
        className: 'ui-gauge__cursor ui-gauge__cursor--fire',
        dataset: { heatScore: positionToScore(local.craftPos).toFixed(3) },
        style: { left: `${(local.craftPos * 100).toFixed(1)}%` },
      });
      local.fireCursorEl = fireCursor;

      const fireBar = el(
        'div',
        {
          className: `ui-craft__fire-box${local.craftActive ? ' ui-craft__fire-box--live' : ''}`,
          dataset: { testid: 'craft-fire-bar' },
        },
        [
          el('div', { className: 'ui-craft__fire-labels' }, [
            el('span', { text: '次品' }),
            el('span', { style: { color: 'var(--jade-bright)' }, text: '中品' }),
            el('span', { style: { color: 'var(--gold-bright)' }, text: '上品(+1)' }),
            el('span', { style: { color: 'var(--jade-bright)' }, text: '中品' }),
            el('span', { text: '次品' }),
          ]),
          el('div', { className: 'ui-gauge__track' }, [
            el('span', { className: 'ui-gauge__zone ui-gauge__zone--steady', style: { width: '60%' } }),
            el('span', { className: 'ui-gauge__zone ui-gauge__zone--perfect', style: { width: '22%' } }),
            fireCursor,
          ]),
        ],
      );

      const startLabel =
        selected.kind === 'talisman'
          ? '提笔凝神'
          : selected.kind === 'gear'
            ? '起火锤炼'
            : '起火开炉';
      const strikeLabel =
        selected.kind === 'talisman'
          ? '落笔成符'
          : selected.kind === 'gear'
            ? '收火成器'
            : '收火成丹';

      const detailNodes = [
        el('div', { className: 'ui-craft__head' }, [
          createSpriteIcon(bridge, 'item', selected.outputDef, outDef.name, 40),
          el('div', { className: 'ui-craft__head-text' }, [
            el('h3', { className: 'ui-craft__title', text: formatShortLabel(selected.label || outDef.name, 6) }),
            el('p', {
              className: 'ui-craft__note',
              dataset: { uiRole: 'detail' },
              text: formatDetail(selected.note || outDef.note || '掌控火候成丹画符。', 25),
            }),
          ]),
        ]),
        el('div', { className: 'ui-craft__ings' }, ingChips),
        fireBar,
        local.lastCraftFeedback
          ? el('div', { className: 'ui-craft__feedback', text: local.lastCraftFeedback })
          : null,
        el('div', { className: 'ui-craft__actions' }, [
          el('button', {
            type: 'button',
            className: 'ui-btn',
            dataset: { testid: 'craft-start-btn', uiRole: 'label' },
            disabled: !canCraft || local.craftActive,
            text: startLabel,
            onClick: () => {
              bridge?.playUiClick?.();
              local.craftActive = true;
              local.craftPos = 0.5;
              local.craftDir = 1;
              local.lastCraftFeedback = '';
              onRerender();
              startAnim(Boolean(state.settings?.reducedMotion));
            },
          }),
          el('button', {
            type: 'button',
            className: 'ui-btn ui-btn--primary',
            dataset: { testid: 'craft-strike-btn', uiRole: 'label' },
            disabled: !canCraft || !local.craftActive,
            text: strikeLabel,
            onClick: () => {
              bridge?.playUiClick?.();
              const heatScore = Number(
                local.fireCursorEl?.dataset?.heatScore ?? positionToScore(local.craftPos),
              );
              local.craftActive = false;
              stopAnim();
              const res = store.dispatch({
                type: 'CRAFT_ITEM',
                recipeId: selected.id,
                heatScore,
              });
              if (res?.state?.notice?.text) {
                local.lastCraftFeedback = formatDetail(res.state.notice.text, 25);
              }
              onRerender();
            },
          }),
        ]),
      ].filter(Boolean);
      detailCol.append(...detailNodes);
    }

    return el('div', { className: 'ui-craft__body' }, [listCol, detailCol]);
  }

  function render(state, { onClose, onRerender }) {
    const activeTab =
      state.cultivationTab === 'craft' || local.tab === 'craft'
        ? local.tab
        : 'practice';

    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-cult',
      dataset: { testid: 'panel-cultivation' },
      role: 'dialog',
      'aria-label': '修行与炼丹',
    });

    const head = el('div', { className: 'ui-panel__head' }, [
      el('div', { className: 'ui-panel__tabs' }, [
        el('button', {
          type: 'button',
          className: 'ui-panel__tab',
          dataset: { testid: 'cultivation-tab-practice', uiRole: 'label' },
          'aria-pressed': String(activeTab === 'practice'),
          text: '吐纳修行',
          onClick: () => {
            bridge?.playUiClick?.();
            local.tab = 'practice';
            local.craftActive = false;
            stopAnim();
            onRerender();
          },
        }),
        el('button', {
          type: 'button',
          className: 'ui-panel__tab',
          dataset: { testid: 'cultivation-tab-craft', uiRole: 'label' },
          'aria-pressed': String(activeTab === 'craft'),
          text: '炼丹画符',
          onClick: () => {
            bridge?.playUiClick?.();
            local.tab = 'craft';
            local.trialActive = false;
            stopAnim();
            onRerender();
          },
        }),
      ]),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        dataset: { testid: 'cultivation-close', uiRole: 'label' },
        text: '收起',
        onClick: () => {
          local.trialActive = false;
          local.craftActive = false;
          stopAnim();
          onClose();
        },
      }),
    ]);

    const body =
      activeTab === 'craft'
        ? renderCraftTab(state, { onRerender })
        : renderPracticeTab(state, { onRerender });

    panel.append(head, body);
    return panel;
  }

  function getSignature(state) {
    const c = state.cultivation || {};
    const items = Array.isArray(state.inventory?.items)
      ? state.inventory.items.map((i) => `${i.def}:${i.qty}:${i.place}`).join(',')
      : '';
    return `${local.tab}|${local.selectedArtSlot}|${local.selectedRecipeId}|${local.trialActive}|${local.craftActive}|${local.lastCraftFeedback}|${c.realm}|${c.xp}|${c.calmBonus}|${c.meditationsToday || 0}|${(c.equippedArts || []).join(',')}|${(c.learnedArts || []).join(',')}|${c.equippedTalisman}|${c.equippedHeartMethod || ''}|${(c.unlockedHeartMethods || []).join(',')}|${state.story?.scene}|${state.clock?.day || 1}|${state.clock?.slot || ''}|${Boolean(state.combat?.active)}|${items}`;
  }

  function onOpen(state) {
    local.tab = state?.cultivationTab === 'craft' ? 'craft' : 'practice';
    local.inspectedHeartId = null;
    local.trialActive = false;
    local.craftActive = false;
    local.lastCraftFeedback = '';
    stopAnim();
  }

  function onCloseCleanup() {
    local.trialActive = false;
    local.craftActive = false;
    stopAnim();
  }

  function handleKeyDown(e) {
    if (e.key !== ' ' && e.key !== 'Enter') return false;
    if (local.trialActive) {
      e.preventDefault();
      const score = Number(local.cursorEl?.dataset?.score ?? positionToScore(local.trialPos));
      local.trialActive = false;
      stopAnim();
      store.dispatch({ type: 'ATTEMPT_BREAKTHROUGH', focusScore: score });
      return true;
    }
    if (local.craftActive) {
      e.preventDefault();
      const heatScore = Number(
        local.fireCursorEl?.dataset?.heatScore ?? positionToScore(local.craftPos),
      );
      local.craftActive = false;
      stopAnim();
      store.dispatch({
        type: 'CRAFT_ITEM',
        recipeId: local.selectedRecipeId,
        heatScore,
      });
      return true;
    }
    return false;
  }

  return { render, getSignature, onOpen, onCloseCleanup, handleKeyDown };
}
