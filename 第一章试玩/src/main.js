// Root integration bootstrap for Chapter 1 RPG (Wave 5: 16 Scenes, Living Town Chatter,
// Companion Assist Q, 4 Heart-Methods, Guqin Puzzle, 12 Enemies, Under-Actor Telegraphs, Offline Ready).

import { createField } from './engine/field.js';
import { createRegion } from './region.js';
import { createGameStore } from './core/state.js';
import {
  canUsePortal,
  getVisibleHotspots,
  getWorldMapData,
  getBountyBoardData,
  getNpcCodex,
} from './core/chapter1.js';
import { RECIPES, getShopCatalog, getTemperSpec } from './core/crafting.js';
import { COMPANIONS, HEART_METHODS, SEALS, getMeditationGain } from './core/cultivation.js';
import { loadManifest, loadImage, resolveAssetUrl } from './engine/assets.js';
import { getSceneDef, getSceneSpawn } from './engine/scenes.js';
import { createNavigator } from './engine/navigation.js';
import { createStage } from './engine/stage.js';
import { createAudioEngine } from './engine/audio.js';
import { createUI } from './ui/index.js';

const MOVE_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

function getSafeStorage() {
  try {
    const s = window.localStorage;
    const probe = '__chapter1_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

async function boot() {
  const stageRoot = document.getElementById('stage-root');
  const uiRoot = document.getElementById('ui-root');
  const bootSplash = document.getElementById('boot-splash');

  let manifest = {};
  try {
    manifest = await loadManifest();
  } catch (err) {
    console.warn('[chapter1] manifest load fallback:', err);
  }

  const store = createGameStore({ storage: getSafeStorage(), resolveSpawn: getSceneSpawn });
  const stage = createStage({ container: stageRoot, manifest });
  const audio = createAudioEngine();

  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      store.dispatch({ type: 'UPDATE_SETTINGS', reducedMotion: true });
    }
  } catch {
    // Ignore matchMedia errors
  }

  const navigators = new Map();
  function getNav(sceneId) {
    const id = sceneId || 'courtyard';
    if (!navigators.has(id)) {
      navigators.set(id, createNavigator(getSceneDef(id)));
    }
    return navigators.get(id);
  }

  const keys = new Set();
  let waypoints = [];
  let combatWaypoints = [];
  let pendingTarget = null; // { type: 'hotspot' | 'portal', id: string }
  let cursorWorld = null;
  let clock = 0;
  let booted = false;
  let heroMoving = false;
  let lastSceneId = null;
  let lastGender = null;
  let lastLearnedCount = 0;
  let lastRealm = 1;
  let lastLanternSig = '';
  let lastNoticeSeq = -1;
  let lastDayTransitionSeq = -1;
  let lastSealSeq = -1;
  let lastOpenPanel = null;
  let lastCombatActive = false;
  let chatterActive = null;
  let chatterNextAt = 4.5;
  let chatterIndex = 0;
  let portalCooldownUntil = 0;
  let blockedPortalWarned = null;
  let rafId = 0;

  function clearMovement() {
    keys.clear();
    waypoints = [];
    combatWaypoints = [];
    pendingTarget = null;
    heroMoving = false;
  }

  function queryVisibleHotspots(state) {
    const sceneId = state.story?.scene || 'courtyard';
    try {
      return getVisibleHotspots(state, sceneId) || {};
    } catch {
      return {};
    }
  }

  function isHotspotVisible(state, h, visMap) {
    const combat = state.combat;
    if (
      combat?.active &&
      (combat.enemyId === h.enemyId ||
        (h.id === 'master' &&
          (combat.enemyId === 'master' || combat.enemyId === 'master-adv' || combat.enemyId === 'master-peak')))
    ) {
      return true;
    }
    const entry = visMap?.[h.id];
    if (entry && typeof entry.visible === 'boolean') return entry.visible;
    if (h.schedule && state.clock?.slot && !h.schedule.includes(state.clock.slot)) {
      return false;
    }
    if (h.id === 'wolf') return state.story?.slope?.status !== 'resolved';
    return true;
  }

  function getDynamicObstacles(state, sceneDef, visMap) {
    const obs = [];
    for (const h of sceneDef.hotspots || []) {
      if (!isHotspotVisible(state, h, visMap)) continue;
      if (h.obstacleRadius > 0) {
        obs.push({ x: h.x, y: h.y, r: h.obstacleRadius });
      }
    }
    return obs;
  }

  function getHotspotsInfo(state = store.getState()) {
    const sceneId = state.story?.scene || 'courtyard';
    const sceneDef = getSceneDef(sceneId);
    const hero = state.hero;
    const combat = state.combat;
    const visMap = queryVisibleHotspots(state);
    const result = [];

    for (const h of sceneDef.hotspots || []) {
      const visible = isHotspotVisible(state, h, visMap);
      const visEntry = visMap[h.id];
      let x = h.x;
      let y = h.y;
      if (
        combat?.active &&
        (combat.enemyId === h.enemyId ||
          (h.id === 'master' &&
            (combat.enemyId === 'master' || combat.enemyId === 'master-adv' || combat.enemyId === 'master-peak')))
      ) {
        x = combat.enemy.x;
        y = combat.enemy.y;
      }
      const dist = hero ? Math.hypot(hero.x - x, hero.y - y) : Infinity;
      const client = stage.worldToClient(x, y);
      result.push({
        id: h.id,
        label: visEntry?.label || h.label,
        hitBox: h.hitBox,
        tag: visEntry?.tag || '',
        indicator: visEntry?.indicator || null,
        x,
        y,
        clientX: client.x,
        clientY: client.y,
        distance: dist,
        near: dist <= (h.interactRadius || 120),
        promptOffsetY: h.promptOffsetY || 96,
        hidden: !visible,
      });
    }
    return result;
  }

  function getPortalsInfo(state = store.getState()) {
    const sceneId = state.story?.scene || 'courtyard';
    const sceneDef = getSceneDef(sceneId);
    const hero = state.hero;
    const result = [];

    for (const p of sceneDef.portals || []) {
      const check = canUsePortal(state, p.id);
      const dist = hero ? Math.hypot(hero.x - p.x, hero.y - p.y) : Infinity;
      const client = stage.worldToClient(p.x, p.y);
      result.push({
        id: p.id,
        label: p.label,
        x: p.x,
        y: p.y,
        clientX: client.x,
        clientY: client.y,
        distance: dist,
        near: dist <= (p.triggerRadius || 44) +
          (sceneId === 'river-pier' && p.id === 'to-south-street' ? 44 : 56),
        allowed: check.allowed,
        reason: check.reason || '',
        targetScene: p.targetScene,
        spawnKey: p.spawnKey,
        promptOffsetY: p.promptOffsetY || 48,
        hidden: Boolean(p.hideWhenLocked && !check.allowed),
      });
    }
    return result;
  }

  function resolveCastAim(state, aimX, aimY) {
    const combat = state.combat;
    if (!combat?.active) return { x: 640, y: 420 };
    if (Number.isFinite(aimX) && Number.isFinite(aimY)) {
      return { x: aimX, y: aimY };
    }
    if (combat.locked && combat.enemy) {
      return { x: combat.enemy.x, y: combat.enemy.y };
    }
    // A stationary pointer over the toolbar must not aim the first shot at the ground.
    if (combat.mode==='spar' && !combat.started && combat.enemy) return {x:combat.enemy.x,y:combat.enemy.y};
    if (cursorWorld && cursorWorld.y < 625) {
      if (combat.enemy) {
        const dx = cursorWorld.x - combat.enemy.x;
        const dy = cursorWorld.y - (combat.enemy.y - 44);
        if (Math.hypot(dx, dy) < 64) {
          return { x: combat.enemy.x, y: combat.enemy.y };
        }
      }
      return { x: cursorWorld.x, y: cursorWorld.y };
    }
    if (combat.enemy) {
      return { x: combat.enemy.x, y: combat.enemy.y };
    }
    const dir = combat.player?.facing || 1;
    return { x: (combat.player?.x || 400) + dir * 240, y: combat.player?.y || 450 };
  }

  function consumeCombatEvents(events, reducedMotion) {
    if (!events || !events.length) return;
    for (const evt of events) {
      stage.vfx.pushEvent(evt, clock, reducedMotion);
      switch (evt.type) {
        case 'dash':
          audio.playDash();
          break;
        case 'perfect_dodge':
          audio.playPerfectDodge();
          ui?.showComboCallout?.(evt.qiGain ? `极限踏影 +${evt.qiGain}气` : '极限踏影 +15气');
          break;
        case 'wave_clear':
          audio.playGauntletGong();
          ui?.showComboCallout?.(
            `第${evt.clearedWave || 1}关破 · +${evt.hpHeal || 30}血 +${evt.qiHeal || 35}气`,
          );
          break;
        case 'companion_assist':
          audio.playCompanionAssist(evt.companionId);
          ui?.showComboCallout?.(evt.skillName || '同道助战!');
          ui?.showCompanionCutIn?.(evt);
          break;
        case 'shadow_blink':
          audio.playShadowBlink();
          break;
        case 'venom_tick':
          audio.playHit(true);
          break;
        case 'counter_stance':
          audio.playCounterStance();
          break;
        case 'cast_start':
          audio.playArtCast(evt.artId, evt.owner);
          break;
        case 'telegraph':
          audio.playTelegraph(evt.kind);
          break;
        case 'hit':
          audio.playHit(evt.target === 'player');
          break;
        case 'ward_block':
          audio.playWardBlock();
          break;
        case 'shield_break':
          audio.playShieldBreak();
          break;
        case 'combo':
          audio.playCombo();
          ui?.showComboCallout?.(evt.label || evt.name || '五行连携');
          break;
        case 'talisman_cast':
          audio.playTalisman(evt.def);
          break;
        case 'boss_phase2':
          audio.playBossPhase2();
          break;
        case 'stagger':
          audio.playStagger();
          break;
        case 'aoe_blast':
          audio.playAoeBlast();
          break;
        case 'dodge_near':
          audio.playDodge();
          break;
        case 'combat_end':
          audio.playCombatEnd(evt.result === 'win');
          break;
      }
    }
  }

  function triggerPlayerCast(aimX, aimY, slotIndex) {
    const state = store.getState();
    if (state.screen !== 'play' || !state.combat?.active || state.combat.paused || state.openPanel) {
      return;
    }
    audio.unlock();
    const target = resolveCastAim(state, aimX, aimY);
    const activeSlot =
      typeof slotIndex === 'number'
        ? slotIndex
        : (state.combat.player?.activeSlot ?? state.cultivation?.activeSlot ?? 0);
    const res = store.dispatch({
      type: 'PLAYER_CAST',
      aimX: target.x,
      aimY: target.y,
      slotIndex: activeSlot,
    });
    if (res.ok && res.events?.length) {
      consumeCombatEvents(res.events, !!state.settings?.reducedMotion);
    }
  }

  function triggerPlayerDash(dirX, dirY) {
    const state = store.getState();
    if (state.screen !== 'play' || !state.combat?.active || state.combat.paused || state.openPanel) {
      return;
    }
    audio.unlock();
    let dx = dirX;
    let dy = dirY;
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) {
      dx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      dy = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      if (dx === 0 && dy === 0 && cursorWorld && state.combat.player) {
        dx = cursorWorld.x - state.combat.player.x;
        dy = cursorWorld.y - state.combat.player.y;
      }
      if (dx === 0 && dy === 0) {
        dx = state.combat.player?.facing || 1;
        dy = 0;
      }
    }
    const res = store.dispatch({ type: 'PLAYER_DASH', dirX: dx, dirY: dy });
    if (res.ok && res.events?.length) {
      consumeCombatEvents(res.events, !!state.settings?.reducedMotion);
    }
  }

  function triggerCombatTalisman(def) {
    const state = store.getState();
    if (state.screen !== 'play' || !state.combat?.active || state.combat.paused || state.openPanel) {
      return;
    }
    audio.unlock();
    const res = store.dispatch({
      type: 'USE_COMBAT_TALISMAN',
      def: def || state.cultivation?.equippedTalisman,
    });
    if (res.ok && res.events?.length) {
      consumeCombatEvents(res.events, !!state.settings?.reducedMotion);
    }
  }

  function triggerCompanionAssist() {
    const state = store.getState();
    if (state.screen !== 'play' || !state.combat?.active || state.combat.paused || state.openPanel) {
      return;
    }
    audio.unlock();
    const res = store.dispatch({ type: 'TRIGGER_COMPANION_ASSIST' });
    if (res.ok && res.events?.length) {
      consumeCombatEvents(res.events, !!state.settings?.reducedMotion);
    }
  }

  let transitionTimer = null;
  function flashSceneTransition(reducedMotion) {
    if (reducedMotion) return;
    stage.stageBox.style.transition = 'none';
    stage.stageBox.style.opacity = '0.68';
    void stage.stageBox.offsetWidth;
    stage.stageBox.style.transition = 'opacity 220ms ease-out';
    stage.stageBox.style.opacity = '1';
    if (transitionTimer) clearTimeout(transitionTimer);
    transitionTimer = setTimeout(() => {
      stage.stageBox.style.transition = '';
    }, 260);
  }

  function syncAudioMusicMode(state) {
    if (state.screen === 'play' && state.combat?.active && !state.combat.result) {
      const eId = state.combat.enemyId;
      if (eId === 'tide-boss') {
        audio.setMusicMode(state.combat.enemy?.phase === 2 ? 'boss2' : 'boss');
      } else if (eId === 'secret-guardian' || eId === 'ferry-remnant') {
        const enraged = (state.combat.enemy?.hp || 0) <= (state.combat.enemy?.maxHp || 1) * 0.5;
        audio.setMusicMode(enraged ? 'boss2' : 'boss');
      } else if (state.combat.mode === 'gauntlet' || state.combat.mode === 'master-gauntlet') {
        const finalThreshold = state.combat.mode === 'master-gauntlet' ? 4 : 3;
        audio.setMusicMode((state.combat.waveIndex || 1) >= finalThreshold ? 'boss2' : 'boss');
      } else {
        audio.setMusicMode('combat');
      }
    } else {
      audio.setMusicMode('explore');
    }
  }

  function syncSceneAndSettings(state) {
    audio.setSettings(state.settings);
    syncAudioMusicMode(state);

    const sceneId = state.story?.scene || 'courtyard';
    const gender = state.hero?.gender || state.draft?.gender || 'male';

    // Celebration SFX/VFX on newly learned art
    const learnedCount = state.cultivation?.learnedArts?.length || (state.story?.lesson?.learnedArtId ? 1 : 0);
    if (learnedCount > lastLearnedCount && lastLearnedCount >= 0 && state.hero && state.screen === 'play') {
      audio.playLearn();
      stage.vfx.pushEvent({ type: 'learn', x: state.hero.x, y: state.hero.y }, clock, !!state.settings?.reducedMotion);
    }
    lastLearnedCount = learnedCount;

    // Celebration SFX/VFX on Realm Breakthrough
    const realm = state.cultivation?.realm || 1;
    if (realm > lastRealm && state.hero && state.screen === 'play') {
      audio.playBreakthrough(true);
      stage.vfx.pushEvent({ type: 'learn', x: state.hero.x, y: state.hero.y }, clock, !!state.settings?.reducedMotion);
    }
    lastRealm = realm;

    // Shrine lantern toggle chime
    const lanternSig = JSON.stringify(state.story?.shrine?.lanterns || null);
    if (lastLanternSig && lanternSig !== lastLanternSig && sceneId === 'old-shrine' && state.screen === 'play') {
      audio.playLantern();
    }
    lastLanternSig = lanternSig;

    // Day-Transition dawn bell & Milestone Seal unlock chime
    if (state.dayTransition && state.dayTransition.seq !== lastDayTransitionSeq) {
      lastDayTransitionSeq = state.dayTransition.seq;
      if (state.screen === 'play') audio.playDayChime();
    }
    if (state.recentSeal && state.recentSeal.seq !== lastSealSeq) {
      lastSealSeq = state.recentSeal.seq;
      if (state.screen === 'play') audio.playSealUnlock();
    }

    // Crafting & failed breakthrough SFX cues from store notices
    if (state.notice && state.notice.seq !== lastNoticeSeq) {
      lastNoticeSeq = state.notice.seq;
      const nt = String(state.notice.text || '');
      if (nt.includes('九转')) audio.playBreakthrough(true);
      else if (nt.includes('心法') || nt.includes('运转')) audio.playHeartMethod();
      else if (nt.includes('演武') || nt.includes('三关')) audio.playGauntletGong();
      else if (nt.includes('古琴') || nt.includes('五音')) audio.playZitherNote(4);
      else if (nt.includes('淬灵') || nt.includes('精炼')) audio.playForgeHammer();
      else if (nt.includes('悬赏') || nt.includes('赏金') || nt.includes('领赏')) audio.playBountyClaim();
      else if (nt.includes('论道')) audio.playDebateMove(state.notice.tone !== 'warn');
      else if (nt.includes('上品')) audio.playCraft('high');
      else if (nt.includes('炼成') || nt.includes('画成') || nt.includes('配成') || nt.includes('刻成')) {
        audio.playCraft('mid');
      } else if (nt.includes('破境') && state.notice.tone === 'warn') {
        audio.playBreakthrough(false);
      }
    }

    // Detect scene change or gender change
    if (sceneId !== lastSceneId || gender !== lastGender) {
      const prevScene = lastSceneId;
      lastSceneId = sceneId;
      field.reset();
      lastGender = gender;
      clearMovement();
      stage.vfx.clear();
      chatterActive = null;
      chatterNextAt = clock + (sceneId==='south-street'?2.8:4.5);
      audio.setScene(sceneId);
      stage.preloadScene(sceneId, gender);

      if (state.screen === 'play' && state.hero) {
        const nav = getNav(sceneId);
        const sceneDef = getSceneDef(sceneId);
        const visMap = queryVisibleHotspots(state);
        const obs = getDynamicObstacles(state, sceneDef, visMap);
        const noticeText = typeof state.notice?.text === 'string' ? state.notice.text : '';
        const isLoadRestore = noticeText.startsWith('已读取');
        const isSceneTravel = Boolean(prevScene && prevScene !== sceneId && !isLoadRestore);

        if (isSceneTravel) {
          audio.playPortal();
          flashSceneTransition(!!state.settings?.reducedMotion);
          portalCooldownUntil = clock + 0.5;
          const spawn = state.hero;
          const safe = nav.isWalkable(spawn.x, spawn.y, obs)
            ? spawn
            : { ...nav.nearestWalkable(spawn.x, spawn.y, obs), facing: spawn.facing };
          store.dispatch({ type: 'SET_HERO_POSE', x: safe.x, y: safe.y, facing: safe.facing });
          stage.resetActorAnim(safe.x, safe.y);
        } else if (!nav.isWalkable(state.hero.x, state.hero.y, obs)) {
          const safe = nav.nearestWalkable(state.hero.x, state.hero.y, obs);
          store.dispatch({ type: 'SET_HERO_POSE', x: safe.x, y: safe.y, facing: state.hero.facing });
          stage.resetActorAnim(safe.x, safe.y);
        } else {
          stage.resetActorAnim(state.hero.x, state.hero.y);
        }
      }
    }

    const combatActive = Boolean(state.combat?.active);
    if (!lastCombatActive && combatActive) {
      cursorWorld = null;
      clearMovement();
    }
    if (lastCombatActive && !combatActive && state.screen === 'play' && state.hero) {
      clearMovement();
      const nav = getNav(sceneId);
      const visMap = queryVisibleHotspots(state);
      const obs = getDynamicObstacles(state, getSceneDef(sceneId), visMap);
      if (!nav.isWalkable(state.hero.x, state.hero.y, obs)) {
        const safe = nav.nearestWalkable(state.hero.x, state.hero.y, obs);
        store.dispatch({ type: 'SET_HERO_POSE', x: safe.x, y: safe.y, facing: state.hero.facing });
        stage.resetActorAnim(safe.x, safe.y);
      }
    }
    lastCombatActive = combatActive;
  }

  // Walk, keyboard action, a label and a direct click converge on the same reach check.
  function availableTargets(state) {
    return [
      ...getHotspotsInfo(state).map(h=>({...h,kind:'hotspot'})),
      ...getPortalsInfo(state).map(p=>({...p,kind:'portal'})),
    ].filter(o=>!o.hidden);
  }
  function getNearestInteraction(){
    const st=store.getState();
    if(st.screen!=='play'||!st.hero||st.activeDialog||st.openPanel||st.combat?.active)return null;
    const task=field.closest(st);
    if(task&&!field.closerPerson(st,task))return null;
    const near=availableTargets(st).filter(t=>t.near);
    near.sort((a,b)=>a.distance-b.distance);
    return near[0] || null;
  }
  function walkTo(goal,target=null,via=[]){
    const st=store.getState();
    const def=getSceneDef(st.story.scene);
    const nav=getNav(def.id);
    const obs=getDynamicObstacles(st,def,queryVisibleHotspots(st));
    clearMovement();
    let start=st.hero;
    for(const end of [...via,goal]){
      if(Math.hypot(end.x-start.x,end.y-start.y)<3)continue;
      const part=nav.findPath(start.x,start.y,end.x,end.y,obs);
      if(!part.length){clearMovement();return false}
      waypoints.push(...part);
      start=part.at(-1);
    }
    if(!waypoints.length)return false;
    pendingTarget=target;
    const end=waypoints[waypoints.length-1];
    stage.vfx.pushEvent({type:'move',x:end.x,y:end.y},clock,!!st.settings.reducedMotion);
    return true;
  }
  function requestInteraction(kind,id,arrived=false) {
    const st=store.getState();
    if(st.screen!=='play'||!st.hero||st.openPanel||st.activeDialog||st.combat?.active)return;
    const target=availableTargets(st).find(t=>t.kind===kind && t.id===id);
    if(!target)return;
    if(field.intercept(kind,id))return;
    if(!target.near){
      if(arrived)return;
      const def=getSceneDef(st.story.scene);
      const spot=(kind==='portal'?def.portals:def.hotspots).find(o=>o.id===id);
      walkTo(spot.interactPos||spot,{kind,id});
      return;
    }
    clearMovement();
    audio.playUiClick();
    if(kind==='portal'){
      store.dispatch({type:'ENTER_PORTAL',portalId:id});
    }else{
      if(Math.abs(st.hero.x-target.x)>8)store.dispatch({type:'SET_HERO_POSE', facing:Math.sign(target.x-st.hero.x)});
      store.dispatch({type:'INTERACT_HOTSPOT',hotspotId:id});
    }
    if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur();
  }
  const field=createField({stage,store,audio,clearMovement,walkTo});
  const region = createRegion({
    stage, store, uiRoot, audio, manifest, clearMovement, requestInteraction, getNav,
    busy: field.blocks, visitGround: field.visitGround,
  });
  const bridge = Object.freeze({
    openRegion: region.open,
    requestInteraction,
    getNearestInteraction,
    manifest,
    resolveAssetUrl,
    loadImage,
    worldToClient: (x, y) => stage.worldToClient(x, y),
    getHotspots: () => getHotspotsInfo(store.getState()),
    getVisibleHotspots: () => queryVisibleHotspots(store.getState()),
    getPortals: () => getPortalsInfo(store.getState()),
    getWorldMapData: () => getWorldMapData(store.getState()),
    getBountyBoardData: () => getBountyBoardData(store.getState()),
    getNpcCodex: () => getNpcCodex(store.getState()),
    getShopCatalog: (shopId) => getShopCatalog(shopId, store.getState()),
    getTemperSpec: (uid) => {
      const st = store.getState();
      const row = st.inventory?.items?.find((it) => it.uid === uid);
      return row ? getTemperSpec(row, st.inventory) : null;
    },
    getRecipes: () => RECIPES,
    getHeartMethods: () => HEART_METHODS,
    getCompanions: () => COMPANIONS,
    getSeals: () => SEALS,
    getMeditationGain: (sceneId) => {
      const st = store.getState();
      return getMeditationGain(
        sceneId || st.story?.scene || 'courtyard',
        st.hero?.aptitude,
        st.cultivation,
        st.clock,
      );
    },
    playUiClick: () => {
      audio.unlock();
      audio.playUiClick();
    },
    playLaunch: () => {audio.playField('bell');audio.playField('water');},
    playZitherNote: (idx) => {
      audio.unlock();
      audio.playZitherNote(idx);
    },
    requestCast: (aimX, aimY, slotIndex) => {
      const enemy = store.getState().combat?.enemy;
      return triggerPlayerCast(aimX ?? enemy?.x, aimY ?? enemy?.y, slotIndex);
    },
    requestDash: (dirX, dirY) => triggerPlayerDash(dirX, dirY),
    requestTalisman: (def) => triggerCombatTalisman(def),
    requestCompanionAssist: () => triggerCompanionAssist(),
    saveSlots: () => store.listSaves(),
  });

  const ui = createUI({ root: uiRoot, store, bridge });

  store.subscribe((nextState) => {
    if(nextState.screen!=='play'||nextState.notice?.text?.startsWith('已读取')&&nextState.notice.seq!==lastNoticeSeq)field.reset();
    if (nextState.openPanel && nextState.openPanel !== lastOpenPanel) {
      // Clear lingering world combat floaters immediately when any modal panel opens
      stage.vfx.clearFloaters();
    }
    lastOpenPanel = nextState.openPanel || null;
    if (nextState.openPanel || nextState.activeDialog || nextState.combat?.active) {
      waypoints = [];
      pendingTarget = null;
      chatterActive = null;
      if (nextState.openPanel || nextState.activeDialog) {
        clearMovement();
      }
    }
    syncSceneAndSettings(nextState);
    ui.update(nextState);
  });

  await stage.preloadScene('courtyard', 'male');
  syncSceneAndSettings(store.getState());

  // --- Pointer Input on Stage ---
  function isUiEventTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        'button, input, textarea, select, a, [role="dialog"], .ui-panel, .ui-dialog, .ui-hud__hotbar, .ui-hud__vitals, .ui-hud__tracker-wrap',
      ),
    );
  }

  stage.stageBox.addEventListener('pointermove', (e) => {
    if (region.active()) return;
    const pt = stage.clientToWorld(e.clientX, e.clientY);
    if (field.trace(e,pt))return;
    if (pt.inside && !isUiEventTarget(e.target)) {
      cursorWorld = { x: pt.x, y: pt.y };
    }
  });

  for(const event of ['pointerup','pointercancel','lostpointercapture']) {
    stage.stageBox.addEventListener(event,e=>field.trace(e,stage.clientToWorld(e.clientX,e.clientY)));
  }
  stage.stageBox.addEventListener('contextmenu', (e) => {
    const state = store.getState();
    if (state.screen === 'play' && state.combat?.active) {
      e.preventDefault();
    }
  });

  stage.stageBox.addEventListener('mousedown', (e) => {
    if (e.button !== 2) return;
    const state = store.getState();
    if (state.screen !== 'play' || !state.combat?.active || state.combat.paused || state.openPanel) return;
    e.preventDefault();
    const pt = stage.clientToWorld(e.clientX, e.clientY);
    if (!pt.inside) return;
    cursorWorld = { x: pt.x, y: pt.y };
    // Right-click always performs an independent directional cast (even if Tab-locked!)
    const enemy = state.combat.enemy;
    const hitEnemy = enemy && Math.hypot(pt.x - enemy.x, pt.y - (enemy.y - 44)) < 64;
    const targetX = hitEnemy ? enemy.x : pt.x;
    const targetY = hitEnemy ? enemy.y : pt.y;
    triggerPlayerCast(targetX, targetY);
  });

  stage.stageBox.addEventListener('pointerdown', (e) => {
    if (region.active()) return;
    audio.unlock();
    if (e.button !== 0 || isUiEventTarget(e.target)) return;
    const state = store.getState();
    if (state.screen !== 'play' || !state.hero || state.openPanel || state.activeDialog) return;

    const pt = stage.clientToWorld(e.clientX, e.clientY);
    if (!pt.inside) return;
    cursorWorld = { x: pt.x, y: pt.y };

    if (state.combat?.active) {
      if (state.combat.paused || state.combat.result) return;
      const enemy = state.combat.enemy;
      if (enemy && Math.hypot(pt.x - enemy.x, pt.y - (enemy.y - 44)) < 64) {
        store.dispatch({ type: 'TOGGLE_LOCK', locked: true });
        audio.playUiClick();
        return;
      }
      const bounds = getSceneDef(state.story.scene).combatBounds || { minX: 110, maxX: 1170, minY: 320, maxY: 640 };
      const gx = Math.max(bounds.minX, Math.min(bounds.maxX, pt.x));
      const gy = Math.max(bounds.minY, Math.min(bounds.maxY, pt.y));
      combatWaypoints = [{ x: gx, y: gy }];
      stage.vfx.pushEvent({ type: 'move', x: gx, y: gy }, clock, !!state.settings?.reducedMotion);
      return;
    }

    if(field.tap(pt,e))return;
    if (state.story.scene === 'courtyard' && pt.x >= 936 && pt.x <= 996 && pt.y >= 290 && pt.y <= 323) {
      requestInteraction('hotspot','master');
      return;
    }
    const targets=availableTargets(state);
    const hit = targets.find(o => {
      if(o.kind !== 'hotspot')return false;
      if(o.hitBox){
        const [left,top,right,bottom] = o.hitBox;
        return pt.x>=left && pt.x<=right && pt.y>=top && pt.y<=bottom;
      }
      return Math.hypot(pt.x-o.x,pt.y-o.y)<40 ||
        (Math.abs(pt.x-o.x)<42 && pt.y<o.y && pt.y>o.y-Math.min(o.promptOffsetY,126));
    }) || targets.find(o=>o.kind==='portal' && Math.hypot(pt.x-o.x,pt.y-o.y)<48);
    if(hit) requestInteraction(hit.kind,hit.id);
    else walkTo(pt);
  });

  function interactNearest(){
    if(field.nearby())return;
    const target=getNearestInteraction();
    if(target)requestInteraction(target.kind,target.id);
  }

  function togglePanelShortcut(state, panel, extra = {}) {
    audio.playUiClick();
    clearMovement();
    if (state.openPanel === panel) {
      store.dispatch({ type: 'CLOSE_PANEL' });
    } else {
      store.dispatch({ type: 'OPEN_PANEL', panel, ...extra });
    }
  }

  window.addEventListener('keydown', (e) => {
    audio.unlock();
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;

    const tag = e.target?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable;
    if (typing && e.code !== 'Escape') return;

    const state = store.getState();

    if (state.screen==='play' && !state.openPanel && !state.activeDialog && !state.combat?.active && field.key(e)) {
      e.preventDefault();
      return;
    }
    if (e.code === 'Escape' && !e.repeat) {
      if (state.screen === 'play') {
        e.preventDefault();
        audio.playUiClick();
        if (state.openPanel) {
          store.dispatch({ type: 'CLOSE_PANEL' });
        } else if (state.activeDialog) {
          store.dispatch({ type: 'CLOSE_DIALOG' });
        } else {
          clearMovement();
          store.dispatch({ type: 'OPEN_PANEL', panel: 'pause' });
        }
      }
      return;
    }

    if (state.screen !== 'play') return;

    if (!e.repeat) {
      if (e.code === 'KeyB') {
        e.preventDefault();
        togglePanelShortcut(state, 'bag', { bagTab: 'bag' });
        return;
      }
      if (e.code === 'KeyJ') {
        e.preventDefault();
        togglePanelShortcut(state, 'journal');
        return;
      }
      if (e.code === 'KeyM' && !state.combat?.active) {
        e.preventDefault();
        togglePanelShortcut(state, 'worldmap');
        return;
      }
      if (e.code === 'KeyC' && !state.combat?.active) {
        e.preventDefault();
        togglePanelShortcut(state, 'cultivation');
        return;
      }
    }

    if (state.openPanel || state.activeDialog) return;

    if (MOVE_KEYS.has(e.code)) {
      e.preventDefault();
      if (e.repeat) return;
      keys.add(e.code);
      waypoints = [];
      combatWaypoints = [];
      pendingTarget = null;
      return;
    }

    if (e.repeat) return;

    if (state.combat?.active) {
      if (e.code === 'Tab') {
        e.preventDefault();
        audio.playUiClick();
        store.dispatch({ type: 'TOGGLE_LOCK' });
        return;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        triggerPlayerDash();
        return;
      }
      if (e.code === 'Digit1' || e.code === 'Numpad1') {
        e.preventDefault();
        triggerPlayerCast(undefined, undefined, 0);
        return;
      }
      if (e.code === 'Digit2' || e.code === 'Numpad2') {
        e.preventDefault();
        triggerPlayerCast(undefined, undefined, 1);
        return;
      }
      if (e.code === 'Digit3' || e.code === 'Numpad3') {
        e.preventDefault();
        triggerPlayerCast(undefined, undefined, 2);
        return;
      }
      if (e.code === 'Digit4' || e.code === 'Numpad4') {
        e.preventDefault();
        triggerCombatTalisman();
        return;
      }
      if (e.code === 'KeyQ') {
        e.preventDefault();
        triggerCompanionAssist();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        triggerPlayerCast();
        return;
      }
    } else if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
      if (e.target instanceof HTMLButtonElement && e.code !== 'KeyE') return;
      e.preventDefault();
      interactNearest(state);
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  function handleBlurOrHide() {
    keys.clear();
    audio.setFocused(!document.hidden);
    const state = store.getState();
    if (document.hidden && state.screen === 'play' && state.combat?.active && !state.combat.paused && !state.openPanel) {
      store.dispatch({ type: 'OPEN_PANEL', panel: 'pause' });
    }
  }
  window.addEventListener('blur', () => {
    keys.clear();
  });
  window.addEventListener('focus', () => {
    audio.setFocused(true);
  });
  document.addEventListener('visibilitychange', handleBlurOrHide);

  // --- Main Simulation & Render Loop ---
  let prevTime = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - prevTime) * 0.001));
    prevTime = now;
    if (region.active()) {
      region.tick(dt);
      rafId = requestAnimationFrame(frame);
      return;
    }
    clock += dt;

    const state = store.getState();
    if (state.screen === 'play' && state.hero) {
      const sceneId = state.story.scene;
      const sceneDef = getSceneDef(sceneId);
      const reducedMotion = !!state.settings?.reducedMotion;
      const keyAxisX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const keyAxisY = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);

      if (state.combat?.active && !state.combat.result) {
        if (!state.combat.paused && !state.openPanel) {
          // Respect 35ms heavy-impact hitstop cleanly (disabled under reducedMotion)
          const frozen = !reducedMotion && stage.vfx.consumeHitstop(dt);
          if (!frozen) {
            let moveX = keyAxisX;
            let moveY = keyAxisY;

            if (!moveX && !moveY && combatWaypoints.length > 0) {
              const goal = combatWaypoints[0];
              const dx = goal.x - state.combat.player.x;
              const dy = goal.y - state.combat.player.y;
              const dist = Math.hypot(dx, dy);
              if (dist <= 6) {
                combatWaypoints.shift();
              } else {
                moveX = dx / dist;
                moveY = dy / dist;
              }
            }

            const cb = sceneDef.combatBounds;
            if (cb) {
              const p = state.combat.player;
              if (p.x <= cb.minX + 2 && moveX < 0) moveX = 0;
              if (p.x >= cb.maxX - 2 && moveX > 0) moveX = 0;
              if (p.y <= cb.minY + 2 && moveY < 0) moveY = 0;
              if (p.y >= cb.maxY - 2 && moveY > 0) moveY = 0;
            }

            const res = store.dispatch({
              type: 'STEP_COMBAT',
              dt,
              input: { moveX, moveY, locked: state.combat.locked },
            });
            if (res.events?.length) {
              consumeCombatEvents(res.events, reducedMotion);
            }
            const latest = store.getState();
            heroMoving = Boolean(
              latest.combat?.active &&
                Math.hypot(latest.combat.player.vx || 0, latest.combat.player.vy || 0) > 4,
            );
          }
        } else {
          heroMoving = false;
        }
      } else if (!state.openPanel && !state.activeDialog) {
        const nav = getNav(sceneId);
        const visMap = queryVisibleHotspots(state);
        const obs = getDynamicObstacles(state, sceneDef, visMap);
        const speed = state.loadout?.speed || 184;
        let stepRes = null;

        if (keyAxisX || keyAxisY) {
          waypoints = [];
          pendingTarget = null;
          stepRes = nav.stepKeyboard(state.hero.x, state.hero.y, keyAxisX, keyAxisY, speed, dt, obs);
        } else if (waypoints.length > 0) {
          stepRes = nav.stepPath(state.hero.x, state.hero.y, waypoints, speed, dt, obs);
        }

        if (stepRes) {
          heroMoving = stepRes.moving;
          const nextFacing = Math.abs(stepRes.dx) > 0.05 ? (stepRes.dx < 0 ? -1 : 1) : state.hero.facing;
          if (stepRes.x !== state.hero.x || stepRes.y !== state.hero.y || nextFacing !== state.hero.facing) {
            store.dispatch({ type: 'SET_HERO_POSE', x: stepRes.x, y: stepRes.y, facing: nextFacing });
          }

          const consumed = field.press(stepRes);
          if (!consumed && stepRes.arrived && pendingTarget) {
            const target = pendingTarget;
            pendingTarget = null;
            if(target.kind==='field')field.intercept('field',target.id,true);
            else requestInteraction(target.kind,target.id,true);
          } else if (!consumed && stepRes.moving && (keyAxisX || keyAxisY || stepRes.arrived) &&
                     clock >= portalCooldownUntil && !pendingTarget && !field.blocks()) {
            let insideAnyPortal = false;
            for (const p of sceneDef.portals || []) {
              const dist = Math.hypot(stepRes.x - p.x, stepRes.y - p.y);
              if (dist <= (p.triggerRadius || 44)) {
                insideAnyPortal = true;
                const check = canUsePortal(store.getState(), p.id);
                if (check.allowed) {
                  blockedPortalWarned = null;
                  requestInteraction('portal',p.id);
                  break;
                } else if (blockedPortalWarned !== p.id) {
                  blockedPortalWarned = p.id;
                  store.dispatch({ type: 'ENTER_PORTAL', portalId: p.id });
                }
              }
            }
            if (!insideAnyPortal) blockedPortalWarned = null;
          }
        } else {
          heroMoving = false;
        }
      } else {
        heroMoving = false;
      }

      const fieldCast=field.update(dt,clock);
      const fresh = store.getState();
      const freshScene = fresh.story.scene;
      const freshSceneDef = getSceneDef(freshScene);
      const visMap = queryVisibleHotspots(fresh);

      let renderHero = fresh.combat?.active ? fresh.combat.player : fresh.hero;
      if (fresh.combat?.active && !fresh.combat.result && renderHero) {
        const aimRef = fresh.combat.locked ? fresh.combat.enemy : cursorWorld;
        const holdingCastPose = renderHero.windup > 0 || (Number.isFinite(renderHero.castAge) && renderHero.castAge < 0.36);
        if (aimRef && !holdingCastPose && Math.abs(aimRef.x - renderHero.x) > 4) {
          renderHero = { ...renderHero, facing: aimRef.x < renderHero.x ? -1 : 1 };
        }
      }

      // Living town ambient chatter bubble scheduler (calm exploration only, every 9-13s)
      let renderChatter = null;
      if (fresh.openPanel || fresh.activeDialog || fresh.combat?.active || field.blocks()) {
        chatterActive = null;
      } else {
        if (chatterActive?.request && fresh.story.gust?.[chatterActive.hotspotId] !== chatterActive.request) {
          chatterActive = null;
          chatterNextAt = clock + 2;
        }
        if (chatterActive && clock >= chatterActive.startedAt + chatterActive.duration) {
          chatterActive = null;
          chatterNextAt = clock + 9 + Math.random() * 4;
        }
        if (!chatterActive && clock >= chatterNextAt && typeof store.getAmbientChatter === 'function') {
          const lines = field.chatter(fresh) || store.getAmbientChatter() || [];
          if (lines.length > 0) {
            const pick = lines[chatterIndex % lines.length];
            chatterIndex += 1;
            const hDef = (freshSceneDef.hotspots || []).find((h) => h.id === pick.hotspotId);
            if (hDef && isHotspotVisible(fresh, hDef, visMap)) {
              chatterActive = {
                hotspotId: pick.hotspotId,
                x: hDef.x,
                y: hDef.y - (hDef.promptOffsetY || 110) - Math.max(36,38/Math.max(.5,Math.min(innerWidth/1280,innerHeight/720))),
                text: pick.line,
                request: pick.request,
                startedAt: clock,
                duration: 4.2,
              };
            } else {
              chatterNextAt = clock + 5;
            }
          } else {
            chatterNextAt = clock + 10;
          }
        }
        if (chatterActive) {
          const age = clock - chatterActive.startedAt;
          const left = chatterActive.duration - age;
          const alpha = Math.min(1, age / 0.35, left / 0.6);
          renderChatter = { x: chatterActive.x, y: chatterActive.y, text: chatterActive.text, alpha };
        }
      }

      stage.render({
        clock,
        sceneId: freshScene,
        timeSlot: fresh.clock?.slot || 'morning',
        hero: fieldCast ? {...renderHero,facing:fieldCast.facing} : renderHero,
        fieldCast,
        drawFieldGround:field.ground,
        gender: fresh.hero?.gender || 'male',
        robe: fresh.loadout?.robe || 'bamboo',
        heart: fresh.loadout?.heart || null,
        heroMoving,
        story: fresh.story,
        combat: fresh.combat,
        visibleHotspots: visMap,
        portals: getPortalsInfo(fresh),
        cursor: cursorWorld,
        chatter: renderChatter,
        reducedMotion: !!fresh.settings?.reducedMotion,
        offerPose: fresh.openPanel === 'folio',
        onFootstep: () => audio.playFootstep(freshSceneDef.surface),
      });

      ui.syncPrompts();
      field.render(fresh,clock);
    } else {
      field.reset();
    }

    rafId = requestAnimationFrame(frame);
  }

  // Expose read-only verification handle per CONTRACT v4 §6
  window.__CHAPTER1_DEBUG__ = Object.freeze({
    getRegion: region.inspect,
    getState: () => store.getState(),
    getClock: () => store.getState().clock,
    getCultivation: () => store.getState().cultivation,
    getStats: () => store.getState().stats,
    getSeals: () => store.getState().seals || [],
    getWorldMapData: () => getWorldMapData(store.getState()),
    getBountyBoardData: () => getBountyBoardData(store.getState()),
    getNpcCodex: () => getNpcCodex(store.getState()),
    getRendererMode: () => stage.rendererMode,
    getSceneDef: () => getSceneDef(store.getState().story?.scene || 'courtyard'),
    getViewportRect: () => stage.getViewportRect(),
    worldToClient: (x, y) => stage.worldToClient(x, y),
    clientToWorld: (cx, cy) => stage.clientToWorld(cx, cy),
    getHotspotsScreen: () => getHotspotsInfo(store.getState()).filter((h) => !h.hidden),
    getPortalsScreen: () => getPortalsInfo(store.getState()).filter((p) => !p.hidden),
    getActorPositions: () => {
      const st = store.getState();
      const sceneDef = getSceneDef(st.story?.scene || 'courtyard');
      const visMap = queryVisibleHotspots(st);
      const hero = st.combat?.active
        ? { x: st.combat.player.x, y: st.combat.player.y, facing: st.combat.player.facing }
        : st.hero
          ? { x: st.hero.x, y: st.hero.y, facing: st.hero.facing }
          : null;
      const npcList = (sceneDef.hotspots || [])
        .filter((h) => h.kind === 'actor' && isHotspotVisible(st, h, visMap))
        .map((h) => ({ id: h.id, label: h.label, x: h.x, y: h.y }));
      let enemy = null;
      if (st.combat?.active) {
        enemy = {
          id: st.combat.enemyId,
          x: st.combat.enemy.x,
          y: st.combat.enemy.y,
          hp: st.combat.enemy.hp,
          shield: st.combat.enemy.shield || 0,
          phase: st.combat.enemy.phase || 1,
          state: st.combat.enemy.state,
          counterStance: Boolean(st.combat.enemy.counterStance),
          debuffs: st.combat.enemy.debuffs || [],
          waveIndex: st.combat.waveIndex ?? null,
          totalWaves: st.combat.totalWaves ?? null,
        };
      } else {
        const sceneEnemy = (sceneDef.hotspots || []).find(
          (h) => h.kind === 'enemy' && isHotspotVisible(st, h, visMap),
        );
        if (sceneEnemy) {
          enemy = { id: sceneEnemy.enemyId || sceneEnemy.id, x: sceneEnemy.x, y: sceneEnemy.y, state: 'idle' };
        }
      }
      return { hero, npcList, enemy };
    },
    isBooted: () => booted,
  });

  const tour = { '#tour': 'city', '#west': 'west', '#inner': 'inner', '#north':'north', '#port':'port', '#heights':'heights',
    '#sluice':'sluice', '#ridge':'ridge' }[location.hash]
    || document.documentElement.dataset.tour;
  if (tour) {
    await region.open(tour);
  }
  if (bootSplash) {
    bootSplash.hidden = true;
  }
  booted = true;
  rafId = requestAnimationFrame(frame);

  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(rafId);
    audio.setFocused(false);
  });
}

boot().catch((err) => {
  console.error('[chapter1] Boot failed:', err);
  const splash = document.getElementById('boot-splash');
  if (splash) {
    splash.hidden = false;
    splash.innerHTML = `<div style="color:#f2e9d8;text-align:center;padding:24px;">
      <p style="margin:0 0 12px;">画卷未能展开，请刷新重试。</p>
      <button onclick="location.reload()" style="background:#b84434;color:#f2e9d8;border:1px solid #c8a45e;padding:8px 18px;cursor:pointer;">重开</button>
    </div>`;
  }
});
