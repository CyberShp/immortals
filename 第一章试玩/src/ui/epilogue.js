import { createLaunch } from './launch.js';
import { formatClockLabel } from '../core/clock.js';
import { el, getPortraitUrl, getSealsList, resolveManifestPath } from './helpers.js';

function buildChronicleRows(ep) {
  const rows = [];
  if (ep.lessonOutcome) rows.push(['庭院首课', ep.lessonOutcome]);
  for (const step of ep.streetHighlights || []) {
    rows.push([step.tag || step.title, step.outcome]);
  }
  if (ep.slopeOutcome?.outcome) rows.push([ep.slopeOutcome.label, ep.slopeOutcome.outcome]);
  if (ep.caveOutcome?.outcome) rows.push([ep.caveOutcome.label, ep.caveOutcome.outcome]);
  if (ep.boarding) rows.push([ep.boarding.label, ep.boarding.detail]);
  if (ep.companionBond?.line) rows.push(['同道', ep.companionBond.line]);
  for (const name of ep.farewells || []) rows.push([name, name + '来江边送行。']);
  return rows;
}

export function createEpilogueView({ store, bridge }) {
  let lastSig = '';

  const root = el('section', {
    className: 'ui-screen ui-epilogue',
    dataset: { testid: 'screen-epilogue' },
    'aria-label': '启舟终幕',
    hidden: true,
  });

  const backdrop = el('div', {
    className: 'ui-backdrop',
    dataset: { uiBackdrop: 'true' },
    'aria-hidden': 'true',
  });

  const depPath =
    bridge?.manifest?.menu?.departure ||
    bridge?.manifest?.scenes?.['ferry-deck']?.src ||
    bridge?.manifest?.scenes?.['river-pier']?.src ||
    bridge?.manifest?.menu?.sky;
  if (depPath) {
    backdrop.style.backgroundImage = `url("${resolveManifestPath(bridge, depPath)}")`;
  }
  // As in character creation, the dressed protagonist belongs to the full-screen
  // scene, separate from the interactive chronicle card.
  const portrait = el('img', {
    className: 'ui-epilogue__portrait', dataset: { uiBackdrop: 'true' }, alt: '', hidden: true,
  });
  backdrop.appendChild(portrait);

  const titleEl = el('h2', { className: 'ui-epilogue__title', text: '舟离临江' });
  const clockEl = el('span', { className: 'ui-tag', dataset: { testid: 'epilogue-clock' } });
  const sealEl = el('span', { className: 'ui-seal', text: '启程' });
  const sideBadgesEl = el('div', {
    className: 'ui-epilogue__side-badges',
    dataset: { testid: 'epilogue-side-badges' },
    hidden: true,
  });
  const combatStatsEl = el('div', {
    className: 'ui-epilogue__combat-stats',
    dataset: { testid: 'epilogue-combat-stats' },
    hidden: true,
  });
  const chronicleEl = el('div', {
    className: 'ui-epilogue__chronicle',
    dataset: { testid: 'epilogue-chronicle' },
  });

  const detailEl = el('p', {
    className: 'ui-epilogue__closing',
    dataset: { uiRole: 'detail', testid: 'epilogue-detail' },
    'aria-live': 'polite',
  });
  const storyEl = el('div', { className: 'ui-epilogue__entries' });
  const keepsakesEl = el('div', { className: 'ui-epilogue__keepsakes' });
  const sections = [
    ['story', '此行', storyEl],
    ['quests', '际遇', sideBadgesEl],
    ['combat', '斗法', combatStatsEl],
    ['items', '随身', keepsakesEl],
  ];
  const sectionButtons = sections.map(([id, title, panel]) => el('button', {
    type: 'button', className: 'ui-epilogue__section', text: title,
    dataset: { testid: 'epilogue-section-' + id, uiRole: 'label' },
    onClick: () => {
      bridge?.playUiClick?.();
      selectSection(panel);
    },
  }));
  const tabs = el('div', { className: 'ui-epilogue__sections', hidden: true }, sectionButtons);
  const book = el('div', {
    className: 'ui-epilogue__book',
    id: 'epilogue-book',
    hidden: true,
  }, sections.map(([, , panel]) => panel));
  const btnRead = el('button', {
    type: 'button',
    className: 'ui-epilogue__read',
    dataset: { testid: 'epilogue-read', uiRole: 'label' },
    'aria-controls': 'epilogue-book',
    'aria-expanded': 'false',
    text: '翻看行记',
  });
  const readingLine = el('div', { className: 'ui-epilogue__line' }, [detailEl, btnRead]);
  chronicleEl.append(readingLine, tabs, book);

  let closing = '';
  function selectEntry(button) {
    const previous = book.querySelector('[aria-pressed="true"]');
    previous?.setAttribute('aria-pressed', 'false');
    button?.setAttribute('aria-pressed', 'true');
    if (button) detailEl.textContent = button.dataset.outcome;
    else detailEl.replaceChildren(...closing.split(/(?<=。)/).map((text) => el('span', { text })));
  }

  function selectSection(panel) {
    sections.forEach(([, , section], index) => {
      section.hidden = section !== panel;
      sectionButtons[index].hidden = !section.childElementCount;
      sectionButtons[index].setAttribute('aria-pressed', String(section === panel));
    });
    selectEntry(panel?.querySelector('button'));
    book.scrollTop = 0;
  }

  function setReading(reading) {
    tabs.hidden = book.hidden = !reading;
    btnRead.setAttribute('aria-expanded', String(reading));
    btnRead.textContent = reading ? '收起行记' : '翻看行记';
    selectSection(reading ? storyEl : null);
  }

  btnRead.addEventListener('click', () => {
    bridge?.playUiClick?.();
    setReading(book.hidden);
  });

  function entry(label, outcome) {
    const button = el('button', {
      type: 'button',
      className: 'ui-epilogue__entry',
      text: label,
      dataset: { uiRole: 'label', outcome },
      'aria-pressed': 'false',
      onClick: () => {
        bridge?.playUiClick?.();
        selectEntry(button);
      },
    });
    return button;
  }

  const btnStay = el('button', {
    type: 'button',
    className: 'ui-btn',
    dataset: { testid: 'epilogue-stay', uiRole: 'label' },
    text: '留在渡口',
    onClick: () => {
      bridge?.playUiClick?.();
      store.dispatch({ type: 'RETURN_TO_PIER_FREE_ROAM' });
    },
  });

  const btnMenu = el('button', {
    type: 'button',
    className: 'ui-btn ui-btn--ghost',
    dataset: { testid: 'epilogue-menu', uiRole: 'label' },
    text: '回主菜单',
    onClick: () => {
      bridge?.playUiClick?.();
      store.dispatch({ type: 'BACK_TO_MENU' });
    },
  });

  const btnNewGame = el('button', {
    type: 'button',
    className: 'ui-btn ui-btn--primary',
    dataset: { testid: 'epilogue-new-game', uiRole: 'label' },
    text: '新建一局',
    onClick: () => {
      bridge?.playUiClick?.();
      store.dispatch({ type: 'OPEN_CREATION' });
    },
  });

  const card = el('div', { className: 'ui-lacquer ui-epilogue__card' }, [
    el('div', { className: 'ui-epilogue__head' }, [
      el('div', { className: 'ui-worldmap__head-left' }, [titleEl, clockEl]),
      sealEl,
    ]),
    chronicleEl,
    el('div', { className: 'ui-epilogue__actions' }, [btnStay, btnMenu, btnNewGame]),
  ]);

  root.append(backdrop, card);
  const launch = createLaunch(root, bridge);

  function update(state) {
    const visible = state.screen === 'epilogue';
    root.hidden = !visible;
    if (!visible) {
      if(lastSig)launch.stop();
      lastSig = '';
      return;
    }

    const ep = state.epilogue || {};
    const sig =
      JSON.stringify(ep) +
      '|' +
      (state.hero?.name || '') +
      '|' +
      JSON.stringify(state.stats || null) +
      '|' +
      (Array.isArray(state.seals) ? state.seals.join(',') : '') +
      '|' +
      (state.settings?.difficulty || 'normal');
    if (sig === lastSig) return;
    if (!lastSig && state.story?.pier?.departed) launch.start(state);
    lastSig = sig;

    backdrop.dataset.slot = state.clock?.slot || 'morning';
    const src = getPortraitUrl(bridge, state.hero?.gender, state.loadout?.robe);
    portrait.hidden = !src;
    if (src) portrait.src = src;
    titleEl.textContent = ep.endingTitle || '舟离临江';
    clockEl.textContent = ep.clockLabel || formatClockLabel(state.clock);
    sealEl.textContent = ep.endingTag || '启程';
    closing = ep.closing || ep.summary || '';
    storyEl.replaceChildren(...buildChronicleRows(ep).map(([label, text]) => entry(label, text)));
    const sideList = ep.sideQuests || [];
    sideBadgesEl.hidden = !sideList.length;
    sideBadgesEl.replaceChildren(...sideList.map((q) => entry(q.title, q.outcome)));

    // Combat Mastery Telemetry (`斗法造诣`)
    combatStatsEl.textContent = '';
    const cs = ep.combatStats || state.stats || null;
    if (cs) {
      combatStatsEl.hidden = false;
      const diff = cs.difficulty || state.settings?.difficulty || 'normal';
      const sealsDone =
        typeof ep.seals?.count === 'number'
          ? ep.seals.count
          : typeof ep.seals?.unlockedCount === 'number'
            ? ep.seals.unlockedCount
            : Array.isArray(ep.seals?.unlocked)
              ? ep.seals.unlocked.length
              : Array.isArray(ep.seals)
                ? ep.seals.length
                : Array.isArray(state.seals)
                  ? state.seals.length
                  : 0;
      const sealsTotal = ep.seals?.total || getSealsList(bridge).length || 9;
      const items = [
        el('span', { className: 'ui-epilogue__k', text: '斗法造诣' }),
        el('span', { className: 'ui-tag', text: `踏影${cs.perfectDodges || 0}` }),
        el('span', { className: 'ui-tag', text: `连携${cs.combosTriggered || 0}` }),
        el('span', { className: 'ui-tag', text: `演武${cs.maxGauntletWave || 0}关` }),
        el('span', { className: 'ui-tag', text: `胜敌${cs.enemiesDefeated || 0}` }),
        cs.companionAssists > 0
          ? el('span', { className: 'ui-tag ui-tag--jade', text: `助战${cs.companionAssists}` })
          : null,
        sealsDone > 0
          ? el('span', { className: 'ui-tag', text: `印记${sealsDone}/${sealsTotal}` })
          : null,
        diff === 'challenge'
          ? el('span', { className: 'ui-tag ui-tag--cinnabar', dataset: { uiRole: 'tag' }, text: '问道险途' })
          : null,
      ].filter(Boolean);
      combatStatsEl.append(...items);
    } else {
      combatStatsEl.hidden = true;
    }

    const keepsakes = [
      ep.realmName,
      ...(ep.learnedArts || []).map((a) => a.name),
      ...(ep.keepsakes || []).map((k) => k.name + (k.qty > 1 ? '×' + k.qty : '')),
    ].filter(Boolean);
    keepsakesEl.hidden = !keepsakes.length;
    keepsakesEl.replaceChildren(...keepsakes.map((text) => el('span', { className: 'ui-tag', text })));
    setReading(false);
  }

  return { root, update, destroy:launch.stop };
}
