import {
  PRESET_NAMES, el, formatDetail, getPortraitUrl, renderAptitudeMatrix, resolveManifestPath,
} from './helpers.js';
import { isValidHeroName } from '../core/rules.js';
import './arrival.css';

// Coordinates are relative to the illustrated desktop, not to the window.
const KEEPSAKES = [
  { id: 'letter', x: 49, y: 63, label: '私拆家书', detail: '昨夜我挑开封蜡，信里提到了渡口。' },
  { id: 'bowl', x: 67, y: 63, label: '替兄挨责', detail: '昨天替哥哥挨了罚，今早抬手还有些酸。' },
  { id: 'sword', x: 85, y: 63, label: '夜偷观剑', detail: '昨夜我隔窗看剑，照样在木桩上划了三道。' },
];

export function createCreationView({ store, bridge }) {
  const local = { aptOpen: false, aptShelf: '灵根', aptIndex: 0, presetIndex: 0 };
  const play = () => bridge.playUiClick?.();
  const root = el('section', {
    className: 'ui-screen ui-creation', dataset: { testid: 'screen-creation' },
    'aria-label': '我的来处', hidden: true,
  });
  const image = (name) => 'url("' + resolveManifestPath(bridge, 'assets/menu/' + name) + '")';
  const home = el('div', { className: 'arrival-home' }, [
    el('div', {
      className: 'arrival-landscape', dataset: { uiBackdrop: 'true' },
      style: { backgroundImage: image('river-city.webp') }, 'aria-hidden': 'true',
    }),
    el('button', {
      type: 'button', className: 'arrival-city', dataset: { testid: 'creation-home-city', uiRole: 'label' },
      text: '江城', onClick: () => changeStep(true),
    }),
    el('div', { className: 'arrival-verse' }, [
      el('p', { text: '推开窗，就能听见江上的橹声。' }),
      el('span', { text: '点江城回家', dataset: { uiRole: 'label' } }),
    ]),
  ]);
  const back = el('button', {
    type: 'button', className: 'arrival-back', dataset: { testid: 'creation-back', uiRole: 'label' },
    text: '返回', onClick: () => {
      if (closePopover()) return;
      if (home.hidden) changeStep(false);
      else {
        play();
        store.dispatch({ type: 'BACK_TO_MENU' });
      }
    },
  });
  const portrait = el('img', {
    className: 'arrival-portrait', dataset: { testid: 'creation-portrait', uiBackdrop: 'true' }, alt: '',
  });
  const describe = el('div', {
    className: 'arrival-note', dataset: { testid: 'creation-memory', uiRole: 'detail' }, 'aria-live': 'polite',
  });
  const name = el('input', {
    type: 'text', className: 'arrival-name', dataset: { testid: 'creation-name-input' }, maxlength: '12',
    placeholder: '一至六字姓名', autocomplete: 'off', spellcheck: 'false', 'aria-label': '人物姓名',
  });
  const error = el('span', { className: 'arrival-error', role: 'alert' });
  const fail = (message) => {
    error.textContent = message;
    name.setAttribute('aria-invalid', String(Boolean(message)));
  };
  const setDraft = (values) => store.dispatch({ type: 'UPDATE_DRAFT', ...values });
  function writeName() {
    const raw = name.value.trim();
    fail(!raw ? '请写下姓名' : isValidHeroName(raw) ? '' : '姓名请写一至六个汉字');
    if (!error.textContent && store.getState().draft?.name !== raw) setDraft({ name: raw });
    return !error.textContent;
  }
  name.addEventListener('input', e => { if (!e.isComposing) writeName(); });
  name.addEventListener('compositionend', writeName);
  name.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      if (confirm.disabled) picks[0].focus();
      else confirm.click();
    }
  });
  const genders = ['male', 'female'].map((gender, i) => el('button', {
    type: 'button', className: 'arrival-gender', text: i ? '女' : '男',
    dataset: { testid: 'creation-gender-' + gender, uiRole: 'label' },
    onClick: () => { play(); setDraft({ gender }); },
  }));
  const genderRow = el('div', { className: 'arrival-genders', role: 'group', 'aria-label': '形貌' }, genders);
  const rename = el('button', {
    type: 'button', className: 'arrival-rename', text: '换名', dataset: { uiRole: 'label' },
    onClick: () => {
      play();
      const pool = PRESET_NAMES[store.getState().draft.gender];
      do { local.presetIndex = (local.presetIndex + 1) % pool.length; }
      while (pool.length > 1 && name.value === pool[local.presetIndex]);
      name.value = pool[local.presetIndex];
      writeName();
    },
  });
  const signature = el('div', { className: 'arrival-identity' }, [
    genderRow,
    el('div', { className: 'arrival-sign' }, [
      el('span', { text: '姓名' }), name, rename,
    ]), error,
  ]);
  const aptitude = el('button', {
    type: 'button', className: 'arrival-apt', dataset: { testid: 'creation-aptitude-toggle', uiRole: 'label' },
    'aria-expanded': 'false', text: '资质',
    onClick: () => { play(); setPopover(!local.aptOpen); },
  });
  const popover = el('div', {
    className: 'ui-lacquer ui-creation__apt-popover', dataset: { testid: 'creation-aptitude-popover' },
    role: 'dialog', 'aria-label': '灵根资质', hidden: true,
  });

  function setPopover(open) {
    local.aptOpen = open;
    popover.hidden = !open;
    for (const target of [memory, invitation, confirm]) target.hidden = open;
    aptitude.setAttribute('aria-expanded', String(open));
    aptitude.textContent = open ? '收资质' : '资质';
    if (!open) return;
    renderAptitudeMatrix({
      container: popover, aptitude: store.getState().draft.aptitude, uiState: local,
      onUiChange: () => setPopover(true), onClose: closePopover, playClick: play, title: '本命资质',
    });
  }
  function closePopover() {
    if (!local.aptOpen) return false;
    setPopover(false);
    aptitude.focus({ preventScroll: true });
    return true;
  }
  const invitation = el('div', { className: 'arrival-letter' }, [
    el('span', { text: '城中小富·十五岁' }),
    el('h2', { text: '长辈家书' }),
    el('p', {}, ['我请了位炼气同道。', el('br'), '早饭后，去院里见见他。']),
  ]);

  function choose(item) {
    play();
    setDraft({ pastEvent: item.id });
  }
  const picks = KEEPSAKES.map((item, i) => {
    const pick = el('button', {
      type: 'button', className: 'arrival-choice',
      dataset: { testid: 'creation-past-' + item.id }, 'aria-keyshortcuts': String(i + 1),
      style: { left: item.x + '%', top: item.y + '%' },
      onClick: () => choose(item),
    }, [
      el('span', { className: 'arrival-hit', 'aria-hidden': 'true' }),
      el('span', { className: 'arrival-tag' }, [
        el('kbd', { text: String(i + 1) }), el('span', { text: item.label, dataset: { uiRole: 'tag' } }),
      ]),
    ]);
    return pick;
  });
  const memory = el('div', { className: 'arrival-memory', role: 'group', 'aria-label': '择一往事' }, [...picks, describe]);
  const confirm = el('button', {
    type: 'button', className: 'arrival-enter', dataset: { testid: 'creation-confirm', uiRole: 'label' },
    text: '入庭', disabled: true, onClick: () => {
      if (confirm.disabled) return;
      if (!writeName()) { name.focus(); return; }
      play();
      const res = store.dispatch({ type: 'CONFIRM_CHARACTER' });
      if (res?.ok === false && res.error) fail(formatDetail(res.error, 25));
    },
  });
  const wax = el('span', { className: 'arrival-wax', hidden: true }, [
    el('i', { className: 'arrival-wax__chip' }),
  ]);
  const desk = el('div', { className: 'arrival-desk', hidden: true }, [
    el('div', {
      className: 'arrival-painting', dataset: { uiBackdrop: 'true' }, 'aria-hidden': 'true',
      style: { backgroundImage: image('desk.png') },
    }, [wax]),
    portrait, invitation, signature, aptitude, memory, confirm, popover,
  ]);

  root.append(home, desk, back);

  function changeStep(toDesk) {
    play();
    home.hidden = toDesk;
    desk.hidden = !toDesk;
    root.focus({ preventScroll: true });
  }
  root.tabIndex = -1;
  root.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.repeat) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      back.click();
    } else if (home.hidden && !local.aptOpen && e.target !== name && /^[123]$/.test(e.key)) {
      e.preventDefault();
      picks[Number(e.key) - 1].click();
    } else if (e.target === root && e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (!home.hidden) home.querySelector('button').click();
      else if (!local.aptOpen) confirm.click();
    }
  });
  function update(state) {
    const wasHidden = root.hidden;
    root.hidden = state.screen !== 'creation';
    if (root.hidden) return;
    if (wasHidden) {
      home.hidden = false;
      desk.hidden = true;
      local.aptShelf = '灵根';
      local.aptIndex = 0;
      setPopover(false);
      fail('');
      root.focus({ preventScroll: true });
    }
    const draft = state.draft;
    const female = draft.gender === 'female';
    if (portrait.dataset.gender !== draft.gender) {
      portrait.src = getPortraitUrl(bridge, draft.gender, 'bamboo');
      portrait.dataset.gender = draft.gender;
      portrait.alt = female ? '少女' : '少年';
      genders.forEach((button, i) => button.setAttribute('aria-pressed', String(i === Number(female))));
    }
    if (wasHidden || (document.activeElement !== name && !error.textContent)) name.value = draft.name || '';
    const chosen = KEEPSAKES.find(item => item.id === draft.pastEvent);
    picks.forEach((button, i) => button.setAttribute('aria-pressed', String(KEEPSAKES[i] === chosen)));
    describe.textContent = chosen?.detail || '昨天的事，你还记得哪一件？';
    wax.hidden = chosen?.id !== 'letter';
    confirm.disabled = !chosen;
  }
  return { root, update, closePopover };
}
