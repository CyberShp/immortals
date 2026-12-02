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
  return {
    name: 'sect-game-assets',
    generateBundle() {
      for (const file of [
        ...bookmarks,
        ...gameDirectories.flatMap((dir) => [...filesIn(dir)]),
      ]) {
        this.emitFile({
          type: 'asset',
          fileName: file,
          source: readFileSync(join(publicRoot, file)),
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
