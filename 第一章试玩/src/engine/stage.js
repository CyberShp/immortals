// Three.js r180 WebGL2 Orthographic Layered HD-2D Pixel Renderer (Wave 4: 14 Scenes,
// Under-Actor Ground Telegraph Layer, Daylight/Night Courtyard Swap & 3-Wave Gauntlet)
// with transparent Canvas 2D fallback when WebGL2 is unavailable/disabled.
import {
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  Mesh,
  PlaneGeometry,
  MeshBasicMaterial,
  Texture,
  SRGBColorSpace,
  DoubleSide,
  NearestFilter,
  LinearFilter,
} from 'three';
import { STAGE_WIDTH, STAGE_HEIGHT, getSceneDef } from './scenes.js';
import { preloadSceneAssets, normalizeAssetKey } from './assets.js';
import {
  createHeroWardrobe,
  createReedMotion,
  createFootsteps,
  createRunTransition,
  isFlightRobe,
  resolveHeroDrawItem,
  resolveMasterDrawItem,
  resolveEnemyDrawItem,
  resolveNpcDrawItem,
  resolvePropDrawItem,
} from './actors.js';
import { createVfxLayer } from './vfx.js';
import { streetForeground } from './street-occlusion.js';
import { REED } from '../hero-atlas.js';

function createShadowTexture(core, mid) {
  const c = document.createElement('canvas');
  c.width = 120;
  c.height = 32;
  const ctx = c.getContext('2d');
  ctx.scale(1, 32 / 120);
  const grad = ctx.createRadialGradient(60, 60, 0, 60, 60, 60);
  grad.addColorStop(0, core);
  grad.addColorStop(0.55, mid);
  grad.addColorStop(1, 'rgba(8, 2, 25, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 120, 120);
  return c;
}

const fallbackBackdrops = new Map();
function getFallbackBackdrop(sceneId) {
  if (fallbackBackdrops.has(sceneId)) return fallbackBackdrops.get(sceneId);
  const c = document.createElement('canvas');
  c.width = STAGE_WIDTH;
  c.height = STAGE_HEIGHT;
  const ctx = c.getContext('2d');
  const palettes = {
    courtyard: ['#1a1728', '#2a2235', '#3e3444', '#554754'],
    'academy-hall': ['#241b16', '#3d2c22', '#573f2e', '#6f5540'],
    'family-hall': ['#241714', '#3d2820', '#54392b', '#664a38'],
    'south-street': ['#21181c', '#352626', '#4c3a32', '#645247'],
    'tea-house': ['#231715', '#3c2820', '#5a3d2b', '#70503a'],
    'craft-lane': ['#241a18', '#3c2924', '#563c30', '#6a5446'],
    'herb-slope': ['#122229', '#1f3940', '#2c4d49', '#3f6354'],
    'medicinal-valley': ['#0f251e', '#1a3e30', '#295642', '#3c6e54'],
    'bamboo-woods': ['#10221c', '#1c3a2c', '#2c543e', '#406a4e'],
    'cliff-pavilion': ['#1a2a38', '#2c4558', '#445864', '#5d6c70'],
    'old-shrine': ['#1a212a', '#2c3540', '#414c54', '#586266'],
    'moon-bridge': ['#10182b', '#1b2742', '#263954', '#384c60'],
    'mist-cave': ['#0d1d24', '#14303a', '#1d444e', '#28525c'],
    'hidden-grotto': ['#0f1c2e', '#182f46', '#21445c', '#2e586e'],
    'river-pier': ['#231926', '#3d2834', '#26444e', '#4c3a30'],
    'ferry-deck': ['#1d1828', '#322638', '#4c3528', '#6a4b36'],
  };
  const [skyTop, skyMid, wall, ground] = palettes[sceneId] || palettes.courtyard;
  const sky = ctx.createLinearGradient(0, 0, 0, 380);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(1, skyMid);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, STAGE_WIDTH, 380);

  ctx.fillStyle = wall;
  ctx.fillRect(0, 220, STAGE_WIDTH, 160);

  const floor = ctx.createLinearGradient(0, 350, 0, STAGE_HEIGHT);
  floor.addColorStop(0, ground);
  floor.addColorStop(1, '#1d161b');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 350, STAGE_WIDTH, STAGE_HEIGHT - 350);

  ctx.strokeStyle = 'rgba(20, 14, 22, 0.32)';
  ctx.lineWidth = 2;
  for (let y = 360; y < STAGE_HEIGHT; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(STAGE_WIDTH, y);
    ctx.stroke();
  }
  fallbackBackdrops.set(sceneId, c);
  return c;
}

// The cast and teacher atlases are about twice the displayed resolution
// at 1x. Precompute one mip level, rather than dropping whole rows of ink
// during minification. Each draw still samples the selected level at the
// nearest physical pixel. At 2x we keep the original detail.
function makeSpriteSampler() {
  const levels = new WeakMap();
  return (item, density) => {
    if (!item.detailAtlas || item.s * density >= 0.67) return item;
    const source = item.img;
    const outfit = source.dataset?.outfit || '';
    let mip = levels.get(source);
    if (!mip) {
      mip = document.createElement('canvas');
      mip.width = source.width / 2;
      mip.height = source.height / 2;
      levels.set(source, mip);
    }
    if (mip.dataset.outfit !== outfit) {
      const ctx = mip.getContext('2d');
      ctx.clearRect(0, 0, mip.width, mip.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, mip.width, mip.height);
      mip.dataset.outfit = outfit;
    }
    return {...item, img: mip, u: item.u / 2, v: item.v / 2, w: item.w / 2, h: item.h / 2, s: item.s * 2};
  };
}

function createWebGLBackend(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, context: gl, alpha: false, antialias: false });
  } catch {
    return null;
  }

  renderer.setClearColor(0x140c0f, 1);
  const scene = new Scene();
  const camera = new OrthographicCamera(0, STAGE_WIDTH, STAGE_HEIGHT, 0, 1, 100);
  camera.position.z = 10;
  const planeGeo = new PlaneGeometry(1, 1);
  const meshes = [];
  let density = 1;

  function setDensity(next) {
    const clamped = Math.max(1, Math.min(2, next));
    if (clamped !== density) {
      density = clamped;
      renderer.setSize(Math.round(STAGE_WIDTH * density), Math.round(STAGE_HEIGHT * density), false);
    }
  }
  renderer.setSize(STAGE_WIDTH, STAGE_HEIGHT, false);

  function getTexture(mesh, image, crisp, dynamic = false, pixelZoom = false) {
    const cache = (mesh.userData.textures ??= new Map());
    if (!cache.has(image)) {
      const tex = new Texture(image);
      tex.colorSpace = SRGBColorSpace;
      tex.generateMipmaps = false;
      tex.minFilter = crisp ? NearestFilter : LinearFilter;
      tex.magFilter = crisp || pixelZoom ? NearestFilter : LinearFilter;
      tex.needsUpdate = true;
      cache.set(image, tex);
    }
    const tex = cache.get(image);
    const outfitKey = image.dataset?.outfit || '';
    if (dynamic || tex.userData.outfit !== outfitKey) {
      tex.userData.outfit = outfitKey;
      tex.needsUpdate = true;
    }
    return tex;
  }

  function draw(list) {
    let i = 0;
    for (const item of list) {
      if (!item || !item.img || !item.img.width || !item.img.height) continue;
      if (!meshes[i]) {
        const mat = new MeshBasicMaterial({
          transparent: true,
          depthTest: false,
          depthWrite: false,
          side: DoubleSide,
        });
        mat.forceSinglePass = true;
        const m = new Mesh(planeGeo, mat);
        m.renderOrder = i;
        scene.add(m);
        meshes.push(m);
      }
      const mesh = meshes[i++];
      mesh.visible = (item.alpha ?? 1) > 0.001;
      if (!mesh.visible) continue;
      const tex = getTexture(mesh, item.img, item.crisp !== false, Boolean(item.dynamic), item.pixelZoom);
      if (mesh.material.map !== tex) {
        mesh.material.map = tex;
        mesh.material.needsUpdate = true;
      }
      mesh.material.opacity = item.alpha ?? 1;

      const iw = item.img.width;
      const ih = item.img.height;
      tex.repeat.set(item.w / iw, item.h / ih);
      tex.offset.set(item.u / iw, 1 - (item.v + item.h) / ih);

      const snap = (val) => Math.round(val * density) / density;
      const crisp = item.crisp !== false;
      const sx = crisp ? snap(item.x) : item.x;
      const sy = crisp ? snap(item.y) : item.y;
      const sw = crisp ? snap(item.w * item.s) : item.w * item.s;
      const sh = crisp ? snap(item.h * item.s) : item.h * item.s;
      const dir = item.dir < 0 ? -1 : 1;

      mesh.scale.set(sw * dir, sh, 1);
      mesh.position.set(sx + sw * dir * 0.5, STAGE_HEIGHT - sy - sh * 0.5, 0);
    }

    for (let j = i; j < meshes.length; j++) {
      meshes[j].visible = false;
    }
    renderer.render(scene, camera);
  }

  function destroy() {
    for (const mesh of meshes) {
      const mapCache = mesh.userData.textures;
      if (mapCache) {
        for (const t of mapCache.values()) t.dispose();
        mapCache.clear();
      }
      mesh.material.dispose();
    }
    planeGeo.dispose();
    renderer.dispose();
  }

  return { mode: 'webgl2', draw, setDensity, destroy };
}

function createCanvas2DBackend(canvas) {
  canvas.width = STAGE_WIDTH;
  canvas.height = STAGE_HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false });
  let density = 1;

  function draw(list) {
    ctx.fillStyle = '#140c0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const item of list) {
      if (!item || !item.img || !item.img.width || !item.img.height) continue;
      if ((item.alpha ?? 1) <= 0.001) continue;
      const crisp = item.crisp !== false;
      ctx.save();
      ctx.imageSmoothingEnabled = !crisp && !(item.pixelZoom && item.s * density > 1);
      if (!crisp) ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = item.alpha ?? 1;
      const px = n => crisp ? Math.round(n * density) : n * density;
      const dx = px(item.x);
      const dy = px(item.y);
      const dw = px(item.w * item.s);
      const dh = px(item.h * item.s);
      const dir = item.dir < 0 ? -1 : 1;
      ctx.translate(dx, dy);
      ctx.scale(dir, 1);
      ctx.drawImage(item.img, item.u, item.v, item.w, item.h, 0, 0, dw, dh);
      ctx.restore();
    }
  }

  function setDensity(next) {
    if (density === next) return;
    density = next;
    canvas.width = Math.round(STAGE_WIDTH * density);
    canvas.height = Math.round(STAGE_HEIGHT * density);
  }
  function destroy() {}

  return { mode: 'canvas2d', draw, setDensity, destroy };
}

function readShrineLanternLit(story, idx) {
  if (story?.shrine?.puzzleSolved || story?.shrine?.aligned) return true;
  const lanterns = story?.shrine?.lanterns;
  if (!lanterns) return false;
  if (Array.isArray(lanterns)) return Boolean(lanterns[idx]);
  const keys = ['left', 'mid', 'right'];
  return Boolean(lanterns[keys[idx]]);
}

export function createStage({ container, manifest }) {
  const stageBox = document.createElement('div');
  stageBox.className = 'chapter1-stage-box';
  Object.assign(stageBox.style, {
    position: 'relative',
    width: '1280px',
    height: '720px',
    overflow: 'hidden',
    background: '#140c0f',
    boxShadow: '0 0 48px rgba(0, 0, 0, 0.65)',
  });

  const worldCanvas = document.createElement('canvas');
  worldCanvas.width = STAGE_WIDTH;
  worldCanvas.height = STAGE_HEIGHT;
  worldCanvas.dataset.testid = 'stage-world-canvas';
  Object.assign(worldCanvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    display: 'block',
    imageRendering: 'pixelated',
  });

  const vfxCanvas = document.createElement('canvas');
  vfxCanvas.width = STAGE_WIDTH;
  vfxCanvas.height = STAGE_HEIGHT;
  vfxCanvas.dataset.testid = 'stage-vfx-canvas';
  Object.assign(vfxCanvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    display: 'block',
    pointerEvents: 'none',
  });

  stageBox.appendChild(worldCanvas);
  stageBox.appendChild(vfxCanvas);
  container.innerHTML = '';
  container.appendChild(stageBox);

  let backend = createWebGLBackend(worldCanvas);
  if (!backend) {
    const fallbackCanvas = document.createElement('canvas');
    fallbackCanvas.width = STAGE_WIDTH;
    fallbackCanvas.height = STAGE_HEIGHT;
    fallbackCanvas.dataset.testid = 'stage-world-canvas';
    Object.assign(fallbackCanvas.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      display: 'block',
      imageRendering: 'pixelated',
    });
    stageBox.replaceChild(fallbackCanvas, worldCanvas);
    backend = createCanvas2DBackend(fallbackCanvas);
  }
  const activeWorldCanvas = stageBox.querySelector('[data-testid="stage-world-canvas"]');
  stageBox.dataset.renderer = backend.mode;

  const vfxCtx = vfxCanvas.getContext('2d');
  // Offscreen canvas for strictly UNDER-ACTOR ground telegraphs & selection rings
  const groundVfxCanvas = document.createElement('canvas');
  groundVfxCanvas.width = STAGE_WIDTH;
  groundVfxCanvas.height = STAGE_HEIGHT;
  const groundVfxCtx = groundVfxCanvas.getContext('2d');
  const vfx = createVfxLayer();
  const images = new Map();
  const sampleSprite = makeSpriteSampler();
  let density = 1;
  const wardrobe = createHeroWardrobe(manifest);
  const reedMotion = createReedMotion();
  const footsteps = createFootsteps(wardrobe.strideMeta);
  const runTransition = createRunTransition();
  const flightPhaseRef = { value: 0 };

  const groundShadow = createShadowTexture('#090617d2', '#10082080');
  const airShadow = createShadowTexture('#090617b2', '#1008205e');

  let viewportRect = { left: 0, top: 0, width: STAGE_WIDTH, height: STAGE_HEIGHT, scale: 1 };
  let lastClock = 0;

  function resize() {
    const parentRect = container.getBoundingClientRect();
    const availW = Math.max(320, parentRect.width || window.innerWidth || STAGE_WIDTH);
    const availH = Math.max(180, parentRect.height || window.innerHeight || STAGE_HEIGHT);
    const scale = Math.min(availW / STAGE_WIDTH, availH / STAGE_HEIGHT);
    const width = Math.round(STAGE_WIDTH * scale);
    const height = Math.round(STAGE_HEIGHT * scale);

    stageBox.style.width = `${width}px`;
    stageBox.style.height = `${height}px`;

    const boxRect = stageBox.getBoundingClientRect();
    viewportRect = {
      left: boxRect.left,
      top: boxRect.top,
      width: boxRect.width || width,
      height: boxRect.height || height,
      scale: (boxRect.width || width) / STAGE_WIDTH,
    };

    const dpr = window.devicePixelRatio || 1;
    density = Math.max(1, Math.min(2, Math.round(width * dpr) / STAGE_WIDTH));
    backend.setDensity(density);
  }

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(container);
  window.addEventListener('resize', resize);
  resize();

  function getViewportRect() {
    const boxRect = stageBox.getBoundingClientRect();
    if (boxRect.width > 0 && boxRect.height > 0) {
      viewportRect = {
        left: boxRect.left,
        top: boxRect.top,
        width: boxRect.width,
        height: boxRect.height,
        scale: boxRect.width / STAGE_WIDTH,
      };
    }
    return { ...viewportRect };
  }

  function worldToClient(x, y) {
    const rect = getViewportRect();
    return {
      x: rect.left + x * rect.scale,
      y: rect.top + y * rect.scale,
    };
  }

  function clientToWorld(clientX, clientY) {
    const rect = getViewportRect();
    const wx = (clientX - rect.left) / (rect.scale || 1);
    const wy = (clientY - rect.top) / (rect.scale || 1);
    const inside = wx >= 0 && wx <= STAGE_WIDTH && wy >= 0 && wy <= STAGE_HEIGHT;
    return { x: wx, y: wy, inside };
  }

  async function preloadScene(sceneId, gender = 'male') {
    const loaded = await preloadSceneAssets(manifest, sceneId, gender);
    for (const [k, img] of loaded.entries()) {
      images.set(k, img);
    }
    return loaded;
  }

  function resetActorAnim(x, y) {
    reedMotion.reset(x, y);
    footsteps.reset(x, y);
    runTransition.reset();
  }

  function makeShadowItem(x, y, scale, isAir = false) {
    if (!(scale > 0)) return null;
    const img = isAir ? airShadow : groundShadow;
    // Tighten light/floating robe contact shadow upward by 3px so feet read firmly grounded on sunlit stone
    const yLift = isAir ? 3 : 0;
    return {
      img,
      u: 0,
      v: 0,
      w: 120,
      h: 32,
      x: x - 60 * scale,
      y: y - yLift - 17 * scale,
      s: scale,
      dir: 1,
      alpha: 1,
      crisp: false,
    };
  }

  function render(frameState) {
    const {
      clock = 0,
      sceneId = 'courtyard',
      timeSlot = 'morning',
      hero,
      gender = 'male',
      robe = 'bamboo',
      heart = null,
      heroMoving = false,
      story = null,
      combat = null,
      fieldCast = null,
      drawFieldGround = null,
      visibleHotspots = null,
      portals = [],
      cursor = null,
      reducedMotion = false,
      onFootstep = null,
      offerPose = false,
    } = frameState;

    const dt = lastClock > 0 ? Math.max(0, Math.min(0.1, clock - lastClock)) : 1 / 60;
    lastClock = clock;

    const sceneDef = getSceneDef(sceneId);
    const sceneManifest = manifest?.scenes?.[sceneId];
    const useDayBackdrop =
      sceneId === 'courtyard' && (timeSlot === 'morning' || timeSlot === 'noon');
    const dayPath = useDayBackdrop
      ? sceneManifest?.daySrc || manifest?.scenes?.[`${sceneId}-day`]?.src
      : null;
    const bgPath = (dayPath && images.get(normalizeAssetKey(dayPath)) ? dayPath : sceneManifest?.src);
    const bgImg = (bgPath && images.get(normalizeAssetKey(bgPath))) || getFallbackBackdrop(sceneId);

    // Render strictly UNDER-ACTOR ground telegraphs/rings/ripples to offscreen layer
    let hasGroundVfx = vfx.renderGround(groundVfxCtx, { ...frameState, timeSlot });
    // World props share the cleared 1280 × 720 ground canvas.
    // They draw before character shadows, so a desk cannot cover a nearby face.
    if (drawFieldGround) {
      groundVfxCtx.save();
      groundVfxCtx.imageSmoothingEnabled = false;
      groundVfxCtx.beginPath();
      try {
        const painted = drawFieldGround(groundVfxCtx);
        hasGroundVfx = hasGroundVfx || painted !== false;
      } finally {
        groundVfxCtx.restore();
        groundVfxCtx.beginPath();
      }
    }

    const drawList = [
      {
        img: bgImg,
        u: 0,
        v: 0,
        w: bgImg.width,
        h: bgImg.height,
        x: 0,
        y: 0,
        s: STAGE_WIDTH / bgImg.width,
        dir: 1,
        alpha: 1,
        crisp: false,
      },
      {
        img: groundVfxCanvas,
        u: 0,
        v: 0,
        w: STAGE_WIDTH,
        h: STAGE_HEIGHT,
        x: 0,
        y: 0,
        s: 1,
        dir: 1,
        alpha: hasGroundVfx ? 1 : 0,
        crisp: false,
        dynamic: hasGroundVfx,
      },
    ];

    const shadows = [];
    const depthItems = [];
    let enemySpriteTopY = null;
    let renderedCombatEnemy = false;
    let castHand = null;

    // 1. Protagonist
    if (hero) {
      const wardrobeRes = wardrobe.update({ gender, robe, heart, images });
      const cast = !combat?.active && fieldCast;
      const player = combat?.active ? combat.player : fieldCast;
      const step = isFlightRobe(robe) ? null : onFootstep;
      const aim = combat?.active && !combat.result
        ? (combat.locked ? combat.enemy : (cursor || combat.enemy))
        : null;
      const gaitState = wardrobeRes.reed
        ? reedMotion.update(hero, player, aim, step, dt, !!combat?.active && !combat.result, wardrobeRes, sceneId)
        : footsteps.update(hero.x, hero.y, hero.facing || 1, heroMoving, clock, step);
      const legacyCast = !wardrobeRes.reed && cast;
      const heroDraw = resolveHeroDrawItem({
        wardrobeResult: wardrobeRes,
        hero: cast?.facing ? {...hero, facing: cast.facing} : hero,
        combatPlayer: player,
        robe,
        sceneId,
        clock,
        dt,
        reducedMotion,
        gaitState: legacyCast ? {...gaitState, running: false, frame: wardrobe.strideMeta.frames} : gaitState,
        flightPhaseRef,
        transitionState: wardrobeRes.reed || cast ? null : runTransition.update(clock, gaitState.running),
      });
      castHand = heroDraw.castHand;
      const sh = makeShadowItem(hero.x, hero.y, heroDraw.shadowScale, heroDraw.flying);
      if (sh) shadows.push(sh);
      depthItems.push(heroDraw);
    }

    // 2. Scene Hotspots (Actors, Enemies, Bosses, Props)
    const hotspots = sceneDef.hotspots || [];
    for (let idx = 0; idx < hotspots.length; idx++) {
      const h = hotspots[idx];
      const visEntry = visibleHotspots ? visibleHotspots[h.id] : null;
      const isFightingThisEnemy = Boolean(
        combat?.active &&
          (combat.enemyId === h.enemyId ||
            (h.id === 'master' &&
              (combat.enemyId === 'master' || combat.enemyId === 'master-adv' || combat.enemyId === 'master-peak'))),
      );

      if (!isFightingThisEnemy) {
        if (visEntry && visEntry.visible === false) continue;
        if (!visEntry && h.schedule && !h.schedule.includes(timeSlot)) continue;
      }

      if (h.id === 'master') {
        const pos = isFightingThisEnemy ? combat.enemy : { x: h.x, y: h.y };
        const facing = isFightingThisEnemy
          ? combat.enemy.facing
          : hero
            ? Math.sign(hero.x - h.x) || -1
            : h.facing;
        const mItem = resolveMasterDrawItem({
          manifest,
          images,
          pos,
          facing,
          combatEnemy: isFightingThisEnemy ? combat.enemy : null,
          telegraphProgress: isFightingThisEnemy ? combat.telegraphs?.[0]?.progress : undefined,
          offerPose,
          sceneId,
          clock,
        });
        if (isFightingThisEnemy) {
          enemySpriteTopY = mItem.headTopY;
          renderedCombatEnemy = true;
        }
        const sh = makeShadowItem(pos.x, pos.y, mItem.shadowScale, false);
        if (sh) shadows.push(sh);
        depthItems.push(mItem);
      } else if (h.kind === 'enemy') {
        const enemyState = isFightingThisEnemy
          ? combat.enemy
          : {
              x: h.x,
              y: h.y,
              facing: hero ? Math.sign(hero.x - h.x) || h.facing : h.facing,
              state: 'idle',
              phase: 1,
            };
        const eItem = resolveEnemyDrawItem({
          manifest,
          images,
          enemyId: h.enemyId || h.id,
          actorKey: h.actorKey,
          enemy: enemyState,
          sceneId,
          clock,
          reducedMotion,
        });
        if (isFightingThisEnemy) {
          enemySpriteTopY = eItem.headTopY;
          renderedCombatEnemy = true;
        }
        const sh = makeShadowItem(enemyState.x, enemyState.y, eItem.shadowScale, false);
        if (sh) shadows.push(sh);
        depthItems.push(eItem);
      } else if (h.kind === 'actor') {
        let actorKey = visEntry?.actorKey || h.actorKey;
        if (h.id === 'farewell-guest' && !story?.slope?.gathererSaved && h.fallbackActorKey && !visEntry?.actorKey) {
          actorKey = h.fallbackActorKey;
        } else if (h.id === 'deck-farewell' && !visEntry?.actorKey && (story?.cliffPavilion?.duelWon || story?.cliffPavilion?.duelDone)) {
          actorKey = 'rivalNpc';
        }
        // Step arena-master neatly onto the weapon-gallery bell sideline during active Gauntlet / Master-Gauntlet combat,
        // keeping wide clearance from the newly grounded bronze-dummy pedestal (x=1016..1104) and sparring court (y>=434).
        const isGauntletSideline =
          h.id === 'arena-master' &&
          combat?.active &&
          (combat.mode === 'gauntlet' || combat.mode === 'master-gauntlet');
        const pos = isGauntletSideline ? { x: 874, y: 394 } : { x: h.x, y: h.y };
        const facing = isGauntletSideline ? -1 : hero ? Math.sign(hero.x - pos.x) || h.facing : h.facing;
        const nItem = resolveNpcDrawItem({
          manifest,
          images,
          actorKey,
          fallbackKey: h.fallbackActorKey,
          gust: sceneId === 'south-street' && !combat?.active ? story?.gust : null,
          hero,
          pos,
          facing,
          sceneId,
          clock,
          phaseOffset: idx * 1.9,
          reducedMotion,
        });
        const sh = makeShadowItem(pos.x, pos.y, nItem.shadowScale, false);
        if (sh) shadows.push(sh);
        depthItems.push(nItem);
      } else if (h.kind === 'prop') {
        if (!h.hasPaintedArt) {
          const harvested =
            (h.id === 'spirit-herb' && !!story?.slope?.herbHarvested) ||
            (h.id === 'bamboo-dew-node' && !!story?.gather?.bambooDewGathered) ||
            (h.id === 'cold-stone-node' && !!story?.gather?.coldStoneGathered);
          const lanternLit =
            h.propType === 'shrine-lantern' ? readShrineLanternLit(story, h.lanternIndex ?? 0) : false;
          const pItem = resolvePropDrawItem({
            manifest,
            images,
            propType: h.propType,
            pos: { x: h.x, y: h.y },
            sceneId,
            harvested,
            lanternLit,
            clock,
            reducedMotion,
          });
          const sh = makeShadowItem(h.x, h.y, pItem.shadowScale, false);
          if (sh) shadows.push(sh);
          depthItems.push(pItem);
        }
      }
    }

    // Render dynamically spawned combat enemies (e.g. 3-Wave Gauntlet in academy-hall)
    if (combat?.active && combat.enemy && !renderedCombatEnemy) {
      const eId = combat.enemyId || 'wolf';
      const isMaster = eId === 'master' || eId === 'master-adv' || eId === 'master-peak';
      const dynItem = isMaster
        ? resolveMasterDrawItem({
            manifest,
            images,
            pos: combat.enemy,
            facing: combat.enemy.facing,
            combatEnemy: combat.enemy,
            telegraphProgress: combat.telegraphs?.[0]?.progress,
            offerPose: false,
            sceneId,
            clock,
          })
        : resolveEnemyDrawItem({
            manifest,
            images,
            enemyId: eId,
            actorKey: combat.enemy.spriteKey,
            enemy: combat.enemy,
            sceneId,
            clock,
            reducedMotion,
          });
      if ((combat.waveTransition || 0) > 0) {
        dynItem.alpha = Math.min(dynItem.alpha, 0.35);
      }
      enemySpriteTopY = dynItem.headTopY;
      const sh = makeShadowItem(combat.enemy.x, combat.enemy.y, dynItem.shadowScale, false);
      if (sh) shadows.push(sh);
      depthItems.push(dynItem);
    }

    if (sceneId === 'south-street') {
      const foreground = streetForeground(bgImg);
      if (foreground) depthItems.push(foreground);
    }

    // Strict foot-Y ascending sort (larger Y = closer to camera = drawn later)
    depthItems.sort((a, b) => a.footY - b.footY);

    for (const sh of shadows) drawList.push(sh);
    for (const it of depthItems) drawList.push(sampleSprite(it, density));

    backend.draw(drawList);
    const effectsCombat = combat?.active && castHand
      ? { ...combat, player: { ...combat.player, castHand } }
      : combat;
    vfx.renderAir(vfxCtx, { ...frameState, combat: effectsCombat, timeSlot, enemySpriteTopY });
  }

  // Region coordinates and local coordinates stay separate. Reuse the existing
  // orthographic stage and wardrobe so switching scale never reloads the hero.
  const traveller = createReedMotion();
  function renderRegion({ art, hero, gender, robe, heart, dt, onFootstep, reset }) {
    const outfit = wardrobe.update({ gender, robe, heart, images });
    const list = [art.backdrop];
    const scenery = art.scenery?.();
    if (scenery) list.push(scenery);
    const sprites = art.residents(manifest.actors.npcs, images);
    const figure = art.figureScale ?? 1;
    for (const sprite of sprites) list.push(makeShadowItem(sprite.footX, sprite.footY, .19 * figure));
    if (outfit.reed) {
      // Scale distance as well as the figure to preserve contact on a small road.
      const scale = 0.45 * figure;
      const pose = { x: hero.x / scale, y: hero.y / scale, facing: hero.facing };
      if (reset) traveller.reset(pose.x, pose.y);
      const gaitState = traveller.update(pose, null, null, onFootstep, dt);
      const sprite = resolveHeroDrawItem({
        wardrobeResult: outfit, hero, robe, sceneId: 'courtyard', clock: 0,
        reducedMotion: true, gaitState,
      });
      const size = 0.23 * figure;
      list.push(makeShadowItem(hero.x, hero.y, size));
      sprites.push(sampleSprite({
        ...sprite, detailAtlas: true,
        x: hero.x - REED.anchor[0] * size * sprite.dir,
        y: hero.y - REED.anchor[1] * size + (gaitState.bob || 0) * scale,
        s: size,
      }, density));
    }
    list.push(...sprites.sort((a,b)=>a.footY-b.footY));
    for (const front of art.foregrounds) {
      if (front.covers(hero)) list.push(front);
    }
    // Use the same camera for the full-resolution artwork, feet and ambient layer.
    const camera = art.camera;
    backend.draw(camera ? list.map(item => ({
      ...item, x: item.x * camera.zoom + camera.x,
      y: item.y * camera.zoom + camera.y, s: item.s * camera.zoom,
    })) : list);
    vfxCtx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    vfxCtx.save();
    if (camera) {
      vfxCtx.translate(camera.x, camera.y);
      vfxCtx.scale(camera.zoom, camera.zoom);
    }
    art.paint(vfxCtx);
    vfxCtx.restore();
  }

  function destroy() {
    ro?.disconnect();
    window.removeEventListener('resize', resize);
    backend.destroy();
    vfx.clear();
    container.innerHTML = '';
  }

  return {
    rendererMode: backend.mode,
    canvas: activeWorldCanvas,
    stageBox,
    vfx,
    preloadScene,
    resetActorAnim,
    renderRegion,
    render,
    resize,
    worldToClient,
    clientToWorld,
    getViewportRect,
    destroy,
  };
}
