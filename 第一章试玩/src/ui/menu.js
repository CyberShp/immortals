import { el, resolveManifestPath } from './helpers.js';

function createFallbackSailSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');

  const p1 = document.createElementNS(ns, 'path');
  p1.setAttribute('d', 'M32 7 L47 43 L32 38 Z');
  p1.setAttribute('fill', '#b84434');

  const p2 = document.createElementNS(ns, 'path');
  p2.setAttribute('d', 'M30 14 L18 43 L30 39 Z');
  p2.setAttribute('fill', '#c8a45e');

  const p3 = document.createElementNS(ns, 'path');
  p3.setAttribute('d', 'M10 47 Q32 56 54 47 L49 54 Q32 60 15 54 Z');
  p3.setAttribute('fill', '#f2e9d8');

  svg.append(p1, p2, p3);
  return svg;
}

export function createMenuView({ store, bridge }) {
  const root = el('section', {
    className: 'ui-screen ui-menu',
    dataset: { testid: 'screen-menu' },
    'aria-label': '主界面',
    hidden: true,
  });

  const backdrop = el('div', {
    className: 'ui-backdrop',
    dataset: { uiBackdrop: 'true' },
    'aria-hidden': 'true',
  });

  const skyPath = bridge?.manifest?.menu?.sky;
  if (skyPath) {
    backdrop.style.backgroundImage = `url("${resolveManifestPath(bridge, skyPath)}")`;
  } else {
    backdrop.style.backgroundImage =
      'linear-gradient(180deg, #1b2232 0%, #2e2524 52%, #1c1411 100%)';
  }

  const crest = el('div', {
    className: 'ui-menu__crest',
    dataset: { testid: 'menu-crest' },
    'aria-hidden': 'true',
  });

  const sailPath = bridge?.manifest?.menu?.sail;
  if (sailPath) {
    const img = el('img', {
      src: resolveManifestPath(bridge, sailPath),
      alt: '',
    });
    img.addEventListener('error', () => {
      crest.textContent = '';
      crest.appendChild(createFallbackSailSvg());
    });
    crest.appendChild(img);
  } else {
    crest.appendChild(createFallbackSailSvg());
  }

  const storageTag = el('span', {
    className: 'ui-tag ui-tag--cinnabar ui-menu__storage-tag',
    text: '临时试玩',
    hidden: true,
  });

  const btnContinue = el('button', {
    type: 'button',
    className: 'ui-btn ui-btn--primary ui-menu__btn',
    dataset: { testid: 'menu-continue', uiRole: 'label' },
    text: '继续游戏',
    hidden: true,
    onClick: () => {
      bridge?.playUiClick?.();
      store.dispatch({ type: 'CONTINUE_GAME' });
    },
  });

  const btnNewGame = el('button', {
    type: 'button',
    className: 'ui-btn ui-btn--primary ui-menu__btn',
    dataset: { testid: 'menu-new-game', uiRole: 'label' },
    text: '新建游戏',
    onClick: () => {
      bridge?.playUiClick?.();
      store.dispatch({ type: 'OPEN_CREATION' });
    },
  });

  const btnLoad = el('button', {
    type: 'button',
    className: 'ui-btn ui-menu__btn',
    dataset: { testid: 'menu-load', uiRole: 'label' },
    text: '读取存档',
    hidden: true,
    onClick: () => {
      bridge?.playUiClick?.();
      store.dispatch({ type: 'OPEN_PANEL', panel: 'saves' });
    },
  });

  const btnSettings = el('button', {
    type: 'button',
    className: 'ui-btn ui-menu__btn',
    dataset: { testid: 'menu-settings', uiRole: 'label' },
    text: '游戏设置',
    onClick: () => {
      bridge?.playUiClick?.();
      store.dispatch({ type: 'OPEN_PANEL', panel: 'settings' });
    },
  });

  const btnTour = el('button', {
    type: 'button',
    className: 'ui-btn ui-menu__btn',
    dataset: { testid: 'menu-tour', uiRole: 'label' },
    text: '漫游江城',
    onClick: () => bridge.openRegion(),
  });
  const nav = el(
    'nav',
    { className: 'ui-menu__nav', 'aria-label': '启程选项' },
    [btnContinue, btnNewGame, btnTour, btnLoad, btnSettings],
  );

  const flecks = el('div', { className: 'arrival-flecks', 'aria-hidden': 'true' });
  for (let i = 0; i < 13; i++) {
    const fleck = el('i', {
      style: {
        left: (4 + (i * 43) % 75) + '%', bottom: ((i * 37) % 58) + '%',
        animationDuration: (8 + (i * 7) % 9) + 's', animationDelay: -(i * 1.6) + 's',
      },
    });
    flecks.append(fleck);
  }
  nav.addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const items = Array.from(nav.children).filter(item => !item.hidden);
    const index = items.indexOf(document.activeElement);
    items[(index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  });
  root.append(backdrop, flecks, crest, storageTag, nav);

  function update(state) {
    const visible = state.screen === 'menu';
    root.hidden = !visible;
    if (!visible) return;

    nav.inert = Boolean(state.openPanel);
    const slots = typeof bridge?.saveSlots === 'function' ? bridge.saveSlots() : [];
    const hasSaves = Array.isArray(slots) && slots.length > 0;

    btnContinue.hidden = !hasSaves;
    btnLoad.hidden = !hasSaves;
    btnNewGame.className = hasSaves
      ? 'ui-btn ui-menu__btn'
      : 'ui-btn ui-btn--primary ui-menu__btn';

    storageTag.hidden = state.storageAvailable !== false;
  }

  return { root, update };
}
