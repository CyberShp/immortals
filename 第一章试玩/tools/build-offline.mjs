import { build } from 'vite';
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_ASSETS_DIR = path.join(ROOT, 'public', 'assets');
const OUTPUT_DIR = path.join(ROOT, 'output');
const OUTPUT_FILE = path.join(OUTPUT_DIR, '第一章试玩.html');

const MIME_MAP = new Map([
  ['.webp', 'image/webp'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.svg', 'image/svg+xml'],
  ['.json', 'application/json'],
  ['.woff2', 'font/woff2'],
  ['.gif', 'image/gif'],
  ['.mp3', 'audio/mpeg'],
]);

function mimeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_MAP.get(ext) || 'application/octet-stream';
}

async function pathExists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

async function walkFiles(dir) {
  const out = [];
  if (!(await pathExists(dir))) return out;
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walkFiles(full)));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

async function collectPublicAssets() {
  const files = await walkFiles(PUBLIC_ASSETS_DIR);
  const assetMap = {};
  const manifestObj = JSON.parse(await readFile(path.join(PUBLIC_ASSETS_DIR, 'manifest.json'), 'utf8'));
  // Leave the historical sources in the workspace, but don't deliver duplicate heroes and sets.
  const superseded = new Set();
  const hero = manifestObj.actors.hero;
  if (hero.reed?.male && hero.reed?.female) {
    for (const key of collectManifestAssetPaths(hero.variants)) superseded.add(key);
    delete hero.variants;
  }
  const used = collectManifestAssetPaths(manifestObj);
  for (const file of ['courtyard.webp', 'courtyard-day.webp', 'south-street.webp', 'jiangcheng.png', 'jiangcheng-west.png', 'jiangcheng-xiguo.png', 'jiangcheng-inner.png']) {
    superseded.add('assets/scenes/' + file);
  }
  let totalRawBytes = 0;

  for (const absPath of files) {
    const relFromPublic = path.relative(path.join(ROOT, 'public'), absPath).split(path.sep).join('/');

    if (relFromPublic === 'assets/manifest.json') continue;
    if (superseded.has(relFromPublic) && !used.has(relFromPublic)) continue;

    const buf = await readFile(absPath);
    totalRawBytes += buf.length;
    const mime = mimeFor(absPath);
    assetMap[relFromPublic] = `data:${mime};base64,${buf.toString('base64')}`;
  }

  return {
    assetMap,
    manifestObj,
    count: Object.keys(assetMap).length,
    totalRawBytes,
  };
}

function safeInlineJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function collectManifestAssetPaths(node, out = new Set()) {
  if (typeof node === 'string') {
    const clean = node.replace(/^\.?\//, '');
    if (clean.startsWith('assets/') && /\.(webp|png|jpe?g|svg|gif)$/i.test(clean)) {
      out.add(clean);
    }
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectManifestAssetPaths(item, out);
  } else if (node && typeof node === 'object') {
    for (const val of Object.values(node)) collectManifestAssetPaths(val, out);
  }
  return out;
}

function inlineHtmlAssetAttributes(html, assetMap) {
  return html.replace(
    /(\b(?:src|href)=["'])(\.?\/)?(assets\/[^"']+)(["'])/gi,
    (match, prefix, _slash, key, suffix) => {
      if (Object.prototype.hasOwnProperty.call(assetMap, key)) {
        return `${prefix}${assetMap[key]}${suffix}`;
      }
      return match;
    },
  );
}

async function run() {
  const { assetMap, manifestObj, count, totalRawBytes } = await collectPublicAssets();

  if (manifestObj) {
    const referenced = collectManifestAssetPaths(manifestObj);
    const missing = [...referenced].filter(
      (key) => !Object.prototype.hasOwnProperty.call(assetMap, key),
    );
    if (missing.length > 0) {
      throw new Error(
        `Offline build failed: manifest.json references missing files:\n  - ${missing.join('\n  - ')}`,
      );
    }
  }

  const buildResult = await build({
    root: ROOT,
    configFile: false,
    base: './',
    publicDir: false,
    logLevel: 'warn',
    build: {
      write: false,
      cssCodeSplit: false,
      assetsInlineLimit: () => true,
      modulePreload: false,
      sourcemap: false,
      reportCompressedSize: false,
      rollupOptions: {
        input: path.join(ROOT, 'index.html'),
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  const outputs = Array.isArray(buildResult) ? buildResult.flatMap((r) => r.output) : buildResult.output;

  const htmlEntry = outputs.find((o) => o.fileName === 'index.html');
  if (!htmlEntry) {
    throw new Error('Offline build failed: index.html not found in Rollup output.');
  }

  let page = String(htmlEntry.source);

  // Strip any modulepreload/preload hints that point to relative assets
  page = page.replace(/<link\b[^>]*rel=["'](?:modulepreload|preload)["'][^>]*>\s*/gi, '');

  // Inline static HTML attribute refs before injecting the big JS chunk
  page = inlineHtmlAssetAttributes(page, assetMap);

  // Inline built CSS, JS entry chunk, and any emitted Vite assets
  for (const part of outputs) {
    if (part.fileName === 'index.html') continue;
    if (part.type === 'chunk') {
      if (!part.isEntry) {
        throw new Error(`Offline build failed: unexpected split chunk "${part.fileName}"`);
      }
      const escapedCode = part.code.replace(/<\/script/gi, '<\\/script');
      const scriptTagRe =
        /<script\b(?=[^>]*\btype=["']module["'])(?=[^>]*\bsrc=["'][^"']+["'])[^>]*><\/script>/i;
      if (!scriptTagRe.test(page)) {
        throw new Error(
          'Offline build failed: entry <script type="module" src="..."> not found in index.html',
        );
      }
      page = page.replace(scriptTagRe, () => `<script type="module">\n${escapedCode}\n</script>`);
    } else if (part.fileName.endsWith('.css')) {
      const escapedCss = String(part.source).replace(/<\/style/gi, '<\\/style');
      const cssLinkRe = /<link\b[^>]*rel=["']stylesheet["'][^>]*>/i;
      if (cssLinkRe.test(page)) {
        page = page.replace(cssLinkRe, () => `<style>\n${escapedCss}\n</style>`);
      } else {
        page = page.replace(/<\/head>/i, () => `<style>\n${escapedCss}\n</style>\n</head>`);
      }
    } else {
      const mime = mimeFor(part.fileName);
      const dataUri = `data:${mime};base64,${Buffer.from(part.source).toString('base64')}`;
      page = page.replaceAll('./' + part.fileName, dataUri);
      page = page.replaceAll(part.fileName, dataUri);
    }
  }

  // Inject offline manifest & asset registry right before the module script
  const bootstrapScript = `<script>
window.__OFFLINE_MODE__ = true;
window.__OFFLINE_MANIFEST__ = ${safeInlineJson(manifestObj)};
window.__OFFLINE_ASSETS__ = ${safeInlineJson(assetMap)};
</script>`;

  if (/<script type="module">/i.test(page)) {
    page = page.replace(/<script type="module">/i, () => `${bootstrapScript}\n<script type="module">`);
  } else {
    page = page.replace(/<\/body>/i, () => `${bootstrapScript}\n</body>`);
  }

  // Guard assertions: no external script/stylesheet or un-inlined ./assets/ links
  if (/<script\b[^>]*\bsrc=/i.test(page)) {
    throw new Error('Offline bundle verification failed: external <script src=...> still present.');
  }
  if (/<link\b[^>]*rel=["']stylesheet["'][^>]*>/i.test(page)) {
    throw new Error('Offline bundle verification failed: external stylesheet link still present.');
  }
  if (/(?:src|href)=["']\.\/assets\//i.test(page)) {
    throw new Error('Offline bundle verification failed: un-inlined ./assets/ URL remains in HTML.');
  }

  await mkdir(OUTPUT_DIR, { recursive: true });
  await writeFile(OUTPUT_FILE, page, 'utf8');
  // Same game, optional direct entry to the isolated walk-through.
  if (process.argv.includes('--tour')) {
    await copyFile(path.join(__dirname, '巡卫营.html'), path.join(OUTPUT_DIR, '巡卫营.html'));
    await writeFile(path.join(OUTPUT_DIR, '江城漫游.html'), page.replace('<html ', '<html data-tour="sluice" '), 'utf8');
  }

  const sizeMB = (Buffer.byteLength(page, 'utf8') / (1024 * 1024)).toFixed(2);
  const rawMB = (totalRawBytes / (1024 * 1024)).toFixed(2);
  console.log(
    `[offline] Built ${path.relative(ROOT, OUTPUT_FILE)} (${sizeMB} MB total, ${count} public assets / ${rawMB} MB raw, manifest v${manifestObj?.version ?? 0})`,
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
