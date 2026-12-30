import './ui.css';
import { createMenuView } from './menu.js';
import { createCreationView } from './creation.js';
import { createHudView } from './hud.js';
import { createPanelsView } from './panels.js';
import { createEpilogueView } from './epilogue.js';

export function createUI({ root, store, bridge = {} }) {
  if (!root) {
    throw new Error('createUI requires a mounted root element');
  }

  root.textContent = '';

  const menu = createMenuView({ store, bridge });
  const creation = createCreationView({ store, bridge });
  const hud = createHudView({ store, bridge });
  const panels = createPanelsView({ store, bridge });
  const epilogue = createEpilogueView({ store, bridge });

  root.append(menu.root, creation.root, hud.root, panels.root, epilogue.root);

  function onKeyDown(e) {
    const state = store.getState();
    if (e.key === 'Escape' && state.screen === 'creation' && creation.closePopover()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (panels.handleKeyDown(e)) {
      e.stopPropagation();
      return;
    }
    if (hud.handleKeyDown(e)) {
      e.stopPropagation();
    }
  }
  window.addEventListener('keydown', onKeyDown, true);

  function update(stateArg) {
    const state = stateArg || store.getState();
    if (!state) return;

    root.dataset.screen = state.screen || 'menu';
    root.dataset.reducedMotion = String(Boolean(state.settings?.reducedMotion));

    menu.update(state);
    creation.update(state);
    hud.update(state);
    panels.update(state);
    epilogue.update(state);
  }

  function syncPrompts() {
    hud.syncPrompts(store.getState());
  }

  function destroy() {
    window.removeEventListener('keydown', onKeyDown, true);
    hud.destroy();
    epilogue.destroy();
    panels.destroy();
    root.textContent = '';
  }

  update(store.getState());

  return {
    update,
    syncPrompts,
    showComboCallout: hud.showComboCallout,
    showCompanionCutIn: hud.showCompanionCutIn,
    destroy,
  };
}
