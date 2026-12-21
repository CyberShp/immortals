import { build } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
const { output } = await build({
  configFile: false,
  base: './',
  build: {
    write: false,
    cssCodeSplit: false,
    assetsInlineLimit: () => true,
    modulePreload: false,
    reportCompressedSize: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
let page = output.find((o) => o.fileName === 'index.html').source;
for (const part of output) {
  if (part.type === 'chunk') {
    if (!part.isEntry) throw Error('Unexpected code split');
    page = page.replace(
      /<script [^>]*src="[^"]+"[^>]*><\/script>/,
      () =>
        '<script type="module">' +
        part.code.replace(/<\/script/gi, '<\\/script') +
        '</script>',
    );
  } else if (part.fileName.endsWith('.css')) {
    page = page.replace(
      /<link [^>]*rel="stylesheet"[^>]*>/,
      () => '<style>' + part.source + '</style>',
    );
  } else if (part.fileName !== 'index.html') {
    const type = part.fileName.endsWith('.svg')
      ? 'image/svg+xml'
      : 'image/webp';
    page = page.replaceAll(
      './' + part.fileName,
      'data:' + type + ';base64,' + Buffer.from(part.source).toString('base64'),
    );
  }
}
if (/(?:src|href)="\.\/assets\//.test(page))
  throw Error('External entry point');
await mkdir('output', { recursive: true });
await writeFile('output/开局试玩.html', page);
