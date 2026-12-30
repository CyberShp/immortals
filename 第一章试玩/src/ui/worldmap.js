import { formatClockLabel } from '../core/clock.js';
import {
  SCENE_IDS,
  SCENE_NAMES,
  el,
  formatDetail,
  formatShortLabel,
} from './helpers.js';

const MAP_POSITIONS = Object.freeze({
  'academy-hall': { x: 13, y: 14 },
  'tea-house': { x: 13, y: 36 },
  'craft-lane': { x: 13, y: 58 },
  'ferry-deck': { x: 13, y: 84 },
  'family-hall': { x: 36, y: 12 },
  courtyard: { x: 36, y: 34 },
  'south-street': { x: 36, y: 56 },
  'river-pier': { x: 36, y: 80 },
  'medicinal-valley': { x: 61, y: 20 },
  'herb-slope': { x: 61, y: 44 },
  'moon-bridge': { x: 61, y: 66 },
  'mist-cave': { x: 61, y: 88 },
  'cliff-pavilion': { x: 87, y: 14 },
  'bamboo-woods': { x: 87, y: 36 },
  'old-shrine': { x: 87, y: 58 },
  'hidden-grotto': { x: 87, y: 82 },
});

const MAP_EDGES = Object.freeze([
  ['academy-hall', 'tea-house', false],
  ['academy-hall', 'south-street', true],
  ['family-hall', 'courtyard', false],
  ['courtyard', 'south-street', false],
  ['tea-house', 'south-street', false],
  ['tea-house', 'craft-lane', false],
  ['craft-lane', 'south-street', false],
  ['south-street', 'herb-slope', false],
  ['south-street', 'river-pier', false],
  ['herb-slope', 'medicinal-valley', false],
  ['bamboo-woods', 'medicinal-valley', false],
  ['herb-slope', 'bamboo-woods', false],
  ['herb-slope', 'river-pier', true],
  ['bamboo-woods', 'cliff-pavilion', false],
  ['bamboo-woods', 'old-shrine', false],
  ['cliff-pavilion', 'old-shrine', true],
  ['cliff-pavilion', 'hidden-grotto', true],
  ['old-shrine', 'mist-cave', false],
  ['old-shrine', 'moon-bridge', false],
  ['river-pier', 'moon-bridge', false],
  ['mist-cave', 'hidden-grotto', true],
  ['mist-cave', 'river-pier', true],
  ['river-pier', 'ferry-deck', false],
]);

function normalizeWorldMapNodes(rawList, state) {
  const curScene = state.story?.scene || 'courtyard';
  const byId = new Map();
  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      const id = item?.id || item?.sceneId;
      if (id) byId.set(id, item);
    }
  }

  return SCENE_IDS.map((id) => {
    const src = byId.get(id) || {};
    const isCurrent = Boolean(src.current ?? id === curScene);
    const unlocked =
      typeof src.unlocked === 'boolean'
        ? src.unlocked
        : typeof src.allowed === 'boolean'
          ? src.allowed
          : isCurrent;
    const canTravel =
      typeof src.canTravel === 'boolean'
        ? src.canTravel
        : !isCurrent && unlocked;
    const visited = Boolean(src.visited ?? isCurrent);
    const timeCost = typeof src.timeCost === 'number' ? src.timeCost : isCurrent ? 0 : 1;
    const activeNpcs = Array.isArray(src.activeNpcs)
      ? src.activeNpcs
      : Array.isArray(src.npcs)
        ? src.npcs
        : [];
    const questPin = src.questPin || src.indicator || (src.hasQuest ? 'main' : null);
    const reason = src.reason || src.lockedReason || '';
    const detail =
      src.summary ||
      src.detail ||
      src.note ||
      src.desc ||
      (isCurrent
        ? '你正身处此地。'
        : canTravel
          ? `快行前往需耗${timeCost}个时段。`
          : reason || '尚待探明通往此处之路。');

    const fallbackPos = MAP_POSITIONS[id] || { x: 50, y: 50 };
    return {
      id,
      name: unlocked ? formatShortLabel(src.name || SCENE_NAMES[id] || id, 6) : '未探明',
      x: typeof src.mapX === 'number' ? src.mapX : typeof src.x === 'number' ? src.x : fallbackPos.x,
      y: typeof src.mapY === 'number' ? src.mapY : typeof src.y === 'number' ? src.y : fallbackPos.y,
      isCurrent,
      unlocked,
      canTravel,
      visited,
      timeCost,
      activeNpcs,
      questPin,
      reason: unlocked ? reason : '可从相邻的地方步行探路。',
      detail: formatDetail(detail, 25),
      tag: isCurrent ? '在此' : canTravel ? (timeCost ? `耗${timeCost}时段` : '不耗时') : '未通',
    };
  });
}

function buildMapEdgesSvg(nodesById) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'ui-map__edges');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');

  for (const [a, b, dashed] of MAP_EDGES) {
    const na = nodesById.get(a);
    const nb = nodesById.get(b);
    const pa = na || MAP_POSITIONS[a];
    const pb = nb || MAP_POSITIONS[b];
    if (!pa || !pb) continue;
    const active = Boolean(na?.unlocked && nb?.unlocked);

    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', String(pa.x));
    line.setAttribute('y1', String(pa.y));
    line.setAttribute('x2', String(pb.x));
    line.setAttribute('y2', String(pb.y));
    line.setAttribute(
      'class',
      `ui-map__edge${active ? ' ui-map__edge--open' : ''}${dashed ? ' ui-map__edge--dash' : ''}`,
    );
    svg.appendChild(line);
  }
  return svg;
}

export function createWorldMapView({ store, bridge }) {
  const local = {
    selectedId: null,
    lastSig: '',
  };

  function render(state, { onClose, onRerender }) {
    const raw =
      typeof bridge?.getWorldMapData === 'function'
        ? bridge.getWorldMapData()
        : null;
    const nodes = normalizeWorldMapNodes(raw, state);
    const nodesById = new Map(nodes.map((n) => [n.id, n]));
    const curScene = state.story?.scene || 'courtyard';

    if (!local.selectedId || !nodesById.has(local.selectedId)) {
      local.selectedId = curScene;
    }
    const selected = nodesById.get(local.selectedId) || nodes[0];
    const clockLabel = formatClockLabel(state.clock);

    const panel = el('section', {
      className: 'ui-lacquer ui-panel ui-worldmap',
      dataset: { testid: 'panel-worldmap' },
      role: 'dialog',
      'aria-label': '十六境舆图',
    });

    const legendItems = [
      { pin: '主', cls: 'main', text: '主线' },
      { pin: '支', cls: 'side', text: '支线' },
      { pin: '夜', cls: 'night', text: '夜摊' },
      { pin: '险', cls: 'boss', text: '险地' },
    ];

    const head = el('div', { className: 'ui-panel__head' }, [
      el('div', { className: 'ui-worldmap__head-left' }, [
        el('h2', { className: 'ui-panel__title', text: '十六境舆图' }),
        el('span', { className: 'ui-tag', dataset: { uiRole: 'tag' }, text: clockLabel }),
        state.clock?.overtime
          ? el('span', { className: 'ui-tag ui-tag--cinnabar', dataset: { uiRole: 'tag' }, text: '候潮' })
          : null,
        el(
          'span',
          {
            className: 'ui-map__legend',
            dataset: { testid: 'worldmap-legend' },
          },
          legendItems.map((it) =>
            el('span', { className: 'ui-map__leg-item' }, [
              el('span', {
                className: `ui-map__leg-pin ui-map__pin--${it.cls}`,
                text: it.pin,
                'aria-hidden': 'true',
              }),
              el('span', { className: 'ui-map__leg-text', text: it.text }),
            ]),
          ),
        ),
      ]),
      el('button', {
        type: 'button',
        className: 'ui-close-btn',
        dataset: { testid: 'worldmap-close', uiRole: 'label' },
        text: '收起',
        onClick: onClose,
      }),
    ]);

    const canvas = el('div', { className: 'ui-map__canvas' }, [
      buildMapEdgesSvg(nodesById),
      ...nodes.map((node) => {
        const isSel = selected?.id === node.id;
        const pinLabel =
          node.questPin === 'main'
            ? '主'
            : node.questPin === 'side'
              ? '支'
              : node.questPin === 'night'
                ? '夜'
                : node.questPin === 'boss'
                  ? '险'
                  : '';

        return el(
          'button',
          {
            type: 'button',
            className: `ui-map__node${node.isCurrent ? ' ui-map__node--current' : ''}${node.unlocked ? '' : ' ui-map__node--locked'}`,
            dataset: {
              testid: `worldmap-node-${node.id}`,
              selected: String(isSel),
            },
            'aria-pressed': String(isSel),
            style: { left: `${node.x}%`, top: `${node.y}%` },
            onClick: () => {
              bridge?.playUiClick?.();
              local.selectedId = node.id;
              onRerender();
            },
            onFocus: () => {
              if (local.selectedId !== node.id) {
                local.selectedId = node.id;
                onRerender();
              }
            },
          },
          [
            pinLabel
              ? el('span', {
                  className: `ui-map__pin ui-map__pin--${node.questPin}`,
                  text: pinLabel,
                  'aria-hidden': 'true',
                })
              : null,
            el('span', { className: 'ui-map__dot', 'aria-hidden': 'true' }),
            el('span', {
              className: 'ui-map__node-label',
              dataset: { uiRole: 'label' },
              text: node.name,
            }),
          ],
        );
      }),
    ]);

    const npcSummary =
      selected.activeNpcs.length > 0
        ? `在场：${selected.activeNpcs.slice(0, 3).join('·')}`
        : selected.unlocked
          ? '此时清静'
          : '路途未明';

    const inCombat = Boolean(state.combat?.active);
    const travelDisabled = inCombat || !selected.canTravel || selected.isCurrent;
    const travelLabel = selected.isCurrent ? '身在此处' : inCombat ? '战时禁行' : '即刻启程';

    const pierTrip = curScene === 'south-street' && selected.id === 'river-pier' && !travelDisabled;
    const gust = state.story?.gust;
    const pending = pierTrip ? [
      gust?.noodle === 'open' && '面棚会烧焦',
      gust?.herb === 'open' && '药包会散落',
    ].filter(Boolean) : [];
    const detailLine = pending.length
      ? '现在离街，' + pending.join('，') + '。'
      :
      inCombat
        ? '交手之中不可借舆图远行。'
        : !selected.canTravel && !selected.isCurrent && selected.reason
          ? formatDetail(selected.reason, 25)
          : selected.detail;

    const footer = el('div', { className: 'ui-map__inspector' }, [
      el('div', { className: 'ui-map__insp-info' }, [
        el('div', { className: 'ui-map__insp-top' }, [
          el('span', { className: 'ui-map__insp-name', text: selected.name }),
          el('span', {
            className: `ui-tag${selected.isCurrent ? ' ui-tag--cinnabar' : selected.canTravel ? ' ui-tag--jade' : ''}`,
            dataset: { uiRole: 'tag' },
            text: selected.tag,
          }),
          el('span', { className: 'ui-map__insp-npcs', text: npcSummary }),
        ]),
        el('p', {
          className: 'ui-map__insp-detail',
          dataset: { testid: 'worldmap-detail', uiRole: 'detail' },
          text: formatDetail(detailLine, 25),
        }),
      ]),
      el('button', {
        type: 'button',
        className: 'ui-btn ui-btn--primary ui-map__travel-btn',
        dataset: { testid: 'worldmap-travel-btn', uiRole: 'label' },
        disabled: travelDisabled,
        text: formatShortLabel(travelLabel, 6),
        onClick: () => {
          bridge?.playUiClick?.();
          store.dispatch({ type: 'FAST_TRAVEL', targetScene: selected.id });
        },
      }),
    ]);

    panel.append(head, canvas, footer);
    return panel;
  }

  function getSignature(state) {
    return `${state.story?.scene || ''}|${state.clock?.day || 1}|${state.clock?.slot || ''}|${Boolean(state.combat?.active)}|${local.selectedId || ''}|${state.revision || 0}`;
  }

  function reset(sceneId) {
    local.selectedId = sceneId || null;
  }

  return { render, getSignature, reset };
}
