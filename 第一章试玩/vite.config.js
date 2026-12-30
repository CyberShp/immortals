import { defineConfig } from 'vite';

const port = Number(process.env.PORT || 4173);
const strictPort = process.env.STRICT_PORT === 'true';

export default defineConfig({
  base: process.env.VITE_BASE || './',
  publicDir: 'public',
  server: {
    host: '127.0.0.1',
    port,
    strictPort,
    hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
  },
  preview: {
    host: '127.0.0.1',
    port,
    strictPort,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    sourcemap: false,
    rollupOptions: {
      input: 'index.html',
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          // Keep shared rules with the quest graph. The region renderer also reads the graph.
          if (id.includes('/src/core/')) return 'quests';
          if (id.includes('/src/engine/')) return 'engine';
          if (id.includes('/src/ui/')) return 'ui';
          return undefined;
        },
      },
    },
  },
});
