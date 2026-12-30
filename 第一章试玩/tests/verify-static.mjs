import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(PROJECT_ROOT, 'public', 'assets', 'manifest.json');
const OFFLINE_HTML = path.join(PROJECT_ROOT, 'output', '第一章试玩.html');
const INDEX_HTML = path.join(PROJECT_ROOT, 'index.html');
const SRC_DIR = path.join(PROJECT_ROOT, 'src');

const FORBIDDEN_TERMS = ['模拟仙府', '修仙歌剧', '第49纪', '归墟', '轮回'];

const V2_REQUIRED_SCENES = [
  'courtyard',
  'family-hall',
  'south-street',
  'craft-lane',
  'herb-slope',
  'bamboo-woods',
  'old-shrine',
  'mist-cave',
  'river-pier',
  'ferry-deck',
];

const V2_REQUIRED_ACTORS = ['enemyRogue', 'enemyGolem', 'enemySerpent', 'bossTide'];
const V2_REQUIRED_NPCS = ['steward', 'alchemist', 'talismanMaster', 'nightMerchant', 'woodScout', 'shrineGuard'];
const V2_REQUIRED_EXT_ITEMS = [
  'bamboo_dew',
  'flame_sand',
  'cold_stone',
  'talisman_paper',
  'peiyuan_pill',
  'qingxin_powder',
  'ward_talisman',
  'thunder_talisman',
  'dark_robe',
  'cloud_robe',
  'lotus_seal',
  'water_charm',
];

const V3_REQUIRED_SCENES = [...V2_REQUIRED_SCENES, 'tea-house', 'cliff-pavilion'];
const V3_REQUIRED_ACTORS = [...V2_REQUIRED_ACTORS, 'enemyRival'];
const V3_REQUIRED_NPCS = [...V2_REQUIRED_NPCS, 'storyteller', 'rivalNpc', 'blacksmith'];
const V3_REQUIRED_PROPS = ['alchemy_stove', 'meditation_mat', 'notice_board', 'cliff_chest'];
const V3_REQUIRED_ITEMS = [...V2_REQUIRED_EXT_ITEMS, 'xuanling_dew', 'tea_letter'];

const V4_REQUIRED_SCENES = [...V3_REQUIRED_SCENES, 'academy-hall', 'hidden-grotto'];
const V4_REQUIRED_ACTORS = [...V3_REQUIRED_ACTORS, 'enemyGuardian'];
const V4_REQUIRED_NPCS = [...V3_REQUIRED_NPCS, 'librarian', 'arenaMaster'];
const V4_REQUIRED_PROPS = [...V3_REQUIRED_PROPS, 'bronze_dummy', 'lore_desk', 'spirit_altar', 'jade_reliquary'];
const V4_REQUIRED_ITEMS = [...V3_REQUIRED_ITEMS, 'taixu_jade', 'gauntlet_medal', 'scroll_frag'];

const V5_REQUIRED_SCENES = [...V4_REQUIRED_SCENES, 'medicinal-valley', 'moon-bridge'];
const V5_REQUIRED_ACTORS = [...V4_REQUIRED_ACTORS, 'enemyToad', 'enemyAssassin'];
const V5_REQUIRED_NPCS = [...V4_REQUIRED_NPCS, 'valleyHermit', 'zitherCultivator'];
const V5_REQUIRED_PROPS = [...V4_REQUIRED_PROPS, 'rare_herb', 'zither_stone', 'herb_pool', 'zither_rack'];
const V5_REQUIRED_ITEMS = [...V4_REQUIRED_ITEMS, 'red_lotus', 'jiuzhuan_pill', 'star_pendant'];

function collectAssetPaths(node, out = new Set()) {
  if (typeof node === 'string') {
    const clean = node.replace(/^\.?\//, '');
    if (clean.startsWith('assets/') && /\.(webp|png|jpe?g|svg|gif)$/i.test(clean)) {
      out.add(clean);
    }
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectAssetPaths(item, out);
  } else if (node && typeof node === 'object') {
    for (const val of Object.values(node)) collectAssetPaths(val, out);
  }
  return out;
}

function walkJsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkJsFiles(full, out);
    else if (/\.(js|mjs|css|html|json)$/i.test(ent.name)) out.push(full);
  }
  return out;
}

const errors = [];

// 1. Check manifest.json and every referenced file
if (!fs.existsSync(MANIFEST_PATH)) {
  errors.push(`Missing manifest: ${MANIFEST_PATH}`);
} else {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const paths = [...collectAssetPaths(manifest)];
  if (paths.length === 0) {
    errors.push('manifest.json contains 0 asset paths');
  }
  for (const rel of paths) {
    const abs = path.join(PROJECT_ROOT, 'public', rel);
    if (!fs.existsSync(abs)) {
      errors.push(`manifest.json references missing asset: public/${rel}`);
    } else if (fs.statSync(abs).size === 0) {
      errors.push(`manifest.json references empty (0-byte) asset: public/${rel}`);
    }
  }
  // Check forbidden terms in manifest
  const manifestStr = JSON.stringify(manifest);
  for (const term of FORBIDDEN_TERMS) {
    if (manifestStr.includes(term)) {
      errors.push(`Forbidden term "${term}" found in public/assets/manifest.json`);
    }
  }
  // Contract v2/v3/v4/v5 schema completeness checks
  if (Number(manifest.version) >= 2) {
    const ver = Number(manifest.version);
    const reqScenes = ver >= 5 ? V5_REQUIRED_SCENES : ver >= 4 ? V4_REQUIRED_SCENES : ver >= 3 ? V3_REQUIRED_SCENES : V2_REQUIRED_SCENES;
    const reqActors = ver >= 5 ? V5_REQUIRED_ACTORS : ver >= 4 ? V4_REQUIRED_ACTORS : ver >= 3 ? V3_REQUIRED_ACTORS : V2_REQUIRED_ACTORS;
    const reqNpcs = ver >= 5 ? V5_REQUIRED_NPCS : ver >= 4 ? V4_REQUIRED_NPCS : ver >= 3 ? V3_REQUIRED_NPCS : V2_REQUIRED_NPCS;
    const reqItems = ver >= 5 ? V5_REQUIRED_ITEMS : ver >= 4 ? V4_REQUIRED_ITEMS : ver >= 3 ? V3_REQUIRED_ITEMS : V2_REQUIRED_EXT_ITEMS;

    for (const sc of reqScenes) {
      if (!manifest.scenes?.[sc]?.src) {
        errors.push(`Manifest v${ver} missing scene entry: scenes.${sc}`);
      }
    }
    if (ver >= 4) {
      if (!manifest.scenes?.courtyard?.daySrc && !manifest.scenes?.['courtyard-day']?.src) {
        errors.push('Manifest v4 missing daylight courtyard entry (scenes.courtyard.daySrc / scenes.courtyard-day)');
      }
    }
    for (const act of reqActors) {
      if (!manifest.actors?.[act]?.src) {
        errors.push(`Manifest v${ver} missing actor entry: actors.${act}`);
      }
    }
    for (const npc of reqNpcs) {
      if (!manifest.actors?.npcs?.[npc]?.src) {
        errors.push(`Manifest v${ver} missing NPC entry: actors.npcs.${npc}`);
      }
    }
    if (!manifest.items?.sheets?.ext?.src) {
      errors.push(`Manifest v${ver} missing items.sheets.ext`);
    }
    for (const it of reqItems) {
      if (!manifest.items?.map?.[it]) {
        errors.push(`Manifest v${ver} missing item mapping: items.map.${it}`);
      }
    }
    if (ver >= 3) {
      const propSheetSrc = manifest.props?.sheet?.src || manifest.props?.sheets?.ext?.src;
      if (!propSheetSrc) {
        errors.push(`Manifest v${ver} missing props.sheet.src (props-ext.webp)`);
      }
      if (ver >= 4 && !manifest.props?.sheetWave4?.src) {
        errors.push('Manifest v4 missing props.sheetWave4.src (props-wave4.webp)');
      }
      if (ver >= 5 && !manifest.props?.sheetWave5?.src) {
        errors.push('Manifest v5 missing props.sheetWave5.src (props-wave5.webp)');
      }
      const reqProps = ver >= 5 ? V5_REQUIRED_PROPS : ver >= 4 ? V4_REQUIRED_PROPS : V3_REQUIRED_PROPS;
      for (const propKey of reqProps) {
        if (!manifest.props?.map?.[propKey] && !manifest.props?.[propKey]) {
          errors.push(`Manifest v${ver} missing prop entry: props.map.${propKey}`);
        }
      }
    }
    if (ver >= 6) {
      const reqPortraits =
        ver >= 7
          ? ['rival', 'zither', 'hermit', 'steward', 'storyteller', 'gatherer', 'shrineGuard']
          : ['rival', 'zither', 'hermit'];
      for (const pKey of reqPortraits) {
        const entry = manifest.portraits?.[pKey];
        if (!(typeof entry === 'string' ? entry : entry?.src)) {
          errors.push(`Manifest v${ver} missing portrait entry: portraits.${pKey}`);
        }
      }
    }
  }
}

// 2. Check index.html and src/** for forbidden legacy/lore terms in non-comment runtime text
for (const file of [INDEX_HTML, ...walkJsFiles(SRC_DIR)]) {
  if (!fs.existsSync(file)) continue;
  const raw = fs.readFileSync(file, 'utf8');
  // Strip single-line and block comments so architectural comments don't false-positive
  let stripped = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
  if (path.relative(PROJECT_ROOT, file) === 'src/core/rules.js') {
    stripped = stripped.replace(/export\s+const\s+FORBIDDEN_WORDS\s*=\s*Object\.freeze\(\[[\s\S]*?\]\);/, '');
  }
  for (const term of FORBIDDEN_TERMS) {
    if (stripped.includes(term)) {
      errors.push(`Forbidden term "${term}" found in runtime code: ${path.relative(PROJECT_ROOT, file)}`);
    }
  }
}

// 3. Check module DAG boundaries from CONTRACT.md (v1 & v2)
for (const file of walkJsFiles(path.join(SRC_DIR, 'core'))) {
  const raw = fs.readFileSync(file, 'utf8');
  const rel = path.relative(PROJECT_ROOT, file);
  if (/\bfrom\s+['"]three['"]/.test(raw) || /\bdocument\./.test(raw) || /\bfrom\s+['"][^'"]*\/(engine|ui)\//.test(raw)) {
    errors.push(`DAG violation in core module ${rel} (must not depend on three/DOM/engine/ui)`);
  }
  // Contract v2 §1: chapter1.js and quests/** must never circularly import state.js or save.js
  if (rel === 'src/core/chapter1.js' || rel.startsWith('src/core/quests/')) {
    if (/\bfrom\s+['"][^'"]*\/?(state|save)\.js['"]/.test(raw)) {
      errors.push(`Core DAG violation in ${rel} (chapter1/quests must not import state.js or save.js)`);
    }
  }
}
for (const file of walkJsFiles(path.join(SRC_DIR, 'engine'))) {
  const raw = fs.readFileSync(file, 'utf8');
  if (/\bfrom\s+['"][^'"]*\/ui\//.test(raw)) {
    errors.push(`DAG violation in engine module ${path.relative(PROJECT_ROOT, file)} (must not import src/ui/)`);
  }
}
for (const file of walkJsFiles(path.join(SRC_DIR, 'ui'))) {
  const raw = fs.readFileSync(file, 'utf8');
  if (/\bfrom\s+['"]three['"]/.test(raw) || /\bfrom\s+['"][^'"]*\/engine\//.test(raw)) {
    errors.push(`DAG violation in ui module ${path.relative(PROJECT_ROOT, file)} (must not import three or src/engine/)`);
  }
}

// 4. Check offline single-file bundle integrity if already built
if (fs.existsSync(OFFLINE_HTML)) {
  const html = fs.readFileSync(OFFLINE_HTML, 'utf8');
  if (!html.includes('window.__OFFLINE_MODE__ = true')) {
    errors.push('output/第一章试玩.html missing window.__OFFLINE_MODE__ = true');
  }
  if (!html.includes('window.__OFFLINE_MANIFEST__')) {
    errors.push('output/第一章试玩.html missing window.__OFFLINE_MANIFEST__');
  }
  if (!html.includes('window.__OFFLINE_ASSETS__')) {
    errors.push('output/第一章试玩.html missing window.__OFFLINE_ASSETS__');
  }
  if (/<script\b[^>]*\bsrc=/i.test(html)) {
    errors.push('output/第一章试玩.html contains external <script src=...>');
  }
  if (/<link\b[^>]*rel=["']stylesheet["']/i.test(html)) {
    errors.push('output/第一章试玩.html contains external stylesheet <link>');
  }
} else {
  errors.push(`Missing offline build output: ${path.relative(PROJECT_ROOT, OFFLINE_HTML)}`);
}

// 5. Wave 8 Grounded Props Architectural Guard (纲领 §3 — zero bare-floor sticker props!)
{
  const { SCENES } = await import(new URL('../src/engine/scenes.js', import.meta.url));
  const sceneEntries = Object.entries(SCENES || {});
  if (sceneEntries.length < 16) {
    errors.push(`Grounded-prop guard expected >=16 scenes in src/engine/scenes.js, found ${sceneEntries.length}`);
  }
  let propCount = 0;
  for (const [sceneId, sceneDef] of sceneEntries) {
    for (const hs of sceneDef?.hotspots || []) {
      if (hs.kind !== 'prop') continue;
      propCount += 1;
      if (hs.hasPaintedArt !== true) {
        errors.push(
          `[纲领§3] Ungrounded sticker prop "${sceneId}.${hs.id}": kind:'prop' must set hasPaintedArt:true (never paste bare-floor stickers!)`,
        );
      }
      if (typeof hs.supportType !== 'string' || hs.supportType.trim().length === 0) {
        errors.push(
          `[纲领§3] Prop "${sceneId}.${hs.id}" missing non-empty supportType (must document architectural/natural support)`,
        );
      }
    }
  }
  if (propCount < 29) {
    errors.push(`Grounded-prop guard expected >=29 prop hotspots across 16 scenes, found ${propCount}`);
  }
}

if (errors.length > 0) {
  console.error('[STATIC AUDIT FAILED]');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log('[STATIC AUDIT PASSED] manifest, DAG boundaries, forbidden terms, grounded props (纲领§3), and offline bundle verified.');
