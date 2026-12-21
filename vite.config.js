import { defineConfig } from 'vite';
const port = Number(process.env.PORT || 3000);
const network = {
  port,
  strictPort: true,
  allowedHosts: [
    '.run.app',
    '.aistudio.google.com',
    '.usercontent.goog',
    '.cloudworkstations.dev',
    '.googleusercontent.com',
    '.scf.usercontent.goog',
  ],
};
export default defineConfig({
  base: process.env.VITE_BASE || './',
  server: {
    ...network,
    hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
  },
  preview: network,
  build: {
    assetsInlineLimit: 0,
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
  },
});
