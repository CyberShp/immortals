import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const publicRoot = fileURLToPath(new URL('./public/', import.meta.url));
const gameDirectories = [
  'sect-cliff',
  'assets/portrait',
  'assets/accessory',
  'assets/icon',
];
const bookmarks = [
  'tingqing/index.html',
  'tingqing/council.html',
  'tingqing-cliff/index.html',
];

function* filesIn(directory: string): Generator<string> {
  for (const entry of readdirSync(join(publicRoot, directory), {
    withFileTypes: true,
  })) {
    const file = directory + '/' + entry.name;
    if (entry.isDirectory()) yield* filesIn(file);
    else if (entry.isFile()) yield file;
  }
}

// The art workshop still uses historical sprite sheets. Ship only the artwork
// used by the fixed scene and the management panels.
function gameAssets(): Plugin {
  let revision = '';
  return {
    name: 'sect-game-assets',
    config(_, { command }) {
      if (command !== 'build') return;
      const hash = createHash('sha256');
      for (const file of [...filesIn('sect-cliff')].sort()) {
        hash.update(file).update(readFileSync(join(publicRoot, file)));
      }
      revision = hash.digest('hex').slice(0, 12);
      return {
        define: { 'import.meta.env.VITE_CLIFF_REV': JSON.stringify(revision) },
      };
    },
    generateBundle() {
      for (const file of [
        ...bookmarks,
        ...gameDirectories.flatMap((dir) => [...filesIn(dir)]),
      ]) {
        let source: Buffer | string = readFileSync(join(publicRoot, file));
        if (file === 'sect-cliff/index.html') {
          source = source
            .toString()
            .replace(/(src|href)="(\.\/[^"]+)"/g, '$1="$2?v=' + revision + '"');
        } else if (file.startsWith('sect-cliff/') && file.endsWith('.js')) {
          // These native ES modules ship verbatim beside the painted map.
          source = source
            .toString()
            .replace(
              /(from ['"]\.\/[^'"]+\.js)(['"])/g,
              '$1?v=' + revision + '$2',
            );
        }
        this.emitFile({
          type: 'asset',
          fileName: file,
          source,
        });
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = new URL(request.url || '/', 'http://localhost').pathname;
        const file = path.slice(
          path.startsWith(server.config.base) ? server.config.base.length : 1,
        );
        const retired =
          file.startsWith('assets/') &&
          !gameDirectories.some((dir) => file.startsWith(dir + '/'));
        const oldVisit =
          /^(tingqing|tingqing-cliff)\/.+/.test(file) &&
          !bookmarks.includes(file);
        if (retired || oldVisit) {
          response.statusCode = 404;
          response.end();
        } else {
          next();
        }
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE || './',
  plugins: [gameAssets()],
  build: { assetsDir: 'bundles', copyPublicDir: false },
});
