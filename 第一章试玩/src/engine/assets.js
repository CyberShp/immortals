// Offline-compatible asset manifest v7 & image preloader for Chapter 1 RPG (16 scenes + 8 painted portraits).
// Supports both standard Vite serving and single-file offline bundles
// injected with window.__OFFLINE_MANIFEST__ and window.__OFFLINE_ASSETS__.

export function normalizeAssetKey(relPath) {
  return String(relPath || '').replace(/^\.?\//, '');
}

export function resolveAssetUrl(relPath) {
  const key = normalizeAssetKey(relPath);
  if (!key) return '';
  if (/^(data:|blob:|https?:)/i.test(key)) return key;
  const map = globalThis.__OFFLINE_ASSETS__;
  if (map && Object.prototype.hasOwnProperty.call(map, key)) {
    return map[key];
  }
  return './' + key;
}

export async function loadManifest() {
  if (globalThis.__OFFLINE_MANIFEST__) {
    return globalThis.__OFFLINE_MANIFEST__;
  }
  const res = await fetch('./assets/manifest.json');
  if (!res.ok) {
    throw new Error(`Failed to load assets/manifest.json (${res.status})`);
  }
  return res.json();
}

const imageCache = new Map();

export function loadImage(relPath) {
  const key = normalizeAssetKey(relPath);
  if (!key) return Promise.resolve(null);
  if (imageCache.has(key)) return imageCache.get(key);

  const url = resolveAssetUrl(key);
  const promise = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') await img.decode();
      } catch {
        // Ignore decode error if image already loaded cleanly
      }
      resolve(img);
    };
    img.onerror = () => {
      resolve(null);
    };
    img.src = url;
  });
  imageCache.set(key, promise);
  return promise;
}

export function getCachedImage(relPath) {
  const key = normalizeAssetKey(relPath);
  return imageCache.get(key) || null;
}

const SCENE_ENEMY_KEYS = {
  courtyard: ['master'],
  'academy-hall': ['enemyWolf', 'enemyRogue', 'enemyGolem', 'enemySerpent', 'enemyRival'],
  'herb-slope': ['enemyWolf'],
  'medicinal-valley': ['enemyToad'],
  'bamboo-woods': ['enemyRogue'],
  'cliff-pavilion': ['enemyRival'],
  'old-shrine': ['enemyGolem'],
  'moon-bridge': ['enemyAssassin'],
  'mist-cave': ['enemySerpent', 'bossTide'],
  'hidden-grotto': ['enemyGuardian'],
  'ferry-deck': ['enemySerpent'],
};

const SCENE_PROP_SHEET_SCENES = new Set([
  'courtyard',
  'academy-hall',
  'south-street',
  'medicinal-valley',
  'cliff-pavilion',
  'moon-bridge',
  'hidden-grotto',
  'family-hall',
  'craft-lane',
]);

export function collectSceneAssetPaths(manifest, sceneId, gender = 'male') {
  const paths = new Set();
  if (!manifest) return [];

  const sceneEntry = manifest.scenes?.[sceneId];
  if (sceneEntry?.src) paths.add(sceneEntry.src);
  if (sceneEntry?.daySrc) paths.add(sceneEntry.daySrc);
  if (sceneEntry?.foregroundSrc) paths.add(sceneEntry.foregroundSrc);
  const dayVariant = manifest.scenes?.[`${sceneId}-day`];
  if (dayVariant?.src) paths.add(dayVariant.src);

  const sex = gender === 'female' ? 'female' : 'male';
  const variants = manifest.actors?.hero?.variants?.[sex];
  const reed = manifest.actors?.hero?.reed;
  if (reed?.[sex]) {
    for (const src of Object.values(reed)) paths.add(src);
  } else if (variants) {
    for (const outfit of Object.values(variants)) {
      if (outfit?.stride) paths.add(outfit.stride);
      if (outfit?.cast) paths.add(outfit.cast);
    }
  }

  for (const enemyKey of SCENE_ENEMY_KEYS[sceneId] || []) {
    const actor = manifest.actors?.[enemyKey];
    if (actor?.src) paths.add(actor.src);
    if (actor?.castSrc) paths.add(actor.castSrc);
  }

  if (SCENE_PROP_SHEET_SCENES.has(sceneId)) {
    const propsSheet = manifest.props?.sheet;
    if (propsSheet?.src) paths.add(propsSheet.src);
    const propsWave4 = manifest.props?.sheetWave4;
    if (propsWave4?.src) paths.add(propsWave4.src);
    const propsWave5 = manifest.props?.sheetWave5;
    if (propsWave5?.src) paths.add(propsWave5.src);
    const relics = manifest.items?.sheets?.relics;
    if (relics?.src) paths.add(relics.src);
    const ext = manifest.items?.sheets?.ext;
    if (ext?.src) paths.add(ext.src);
  }

  const npcs = manifest.actors?.npcs;
  if (npcs) {
    for (const def of Object.values(npcs)) {
      if (def?.src) paths.add(def.src);
    }
  }
  return Array.from(paths);
}

export async function preloadSceneAssets(manifest, sceneId, gender = 'male') {
  const paths = collectSceneAssetPaths(manifest, sceneId, gender);
  const results = await Promise.all(
    paths.map((p) => loadImage(p).then((img) => [normalizeAssetKey(p), img])),
  );
  const map = new Map();
  for (const [k, img] of results) {
    if (img) map.set(k, img);
  }
  return map;
}
