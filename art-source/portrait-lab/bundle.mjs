import fs from 'node:fs';
import sharp from 'sharp';
import rects from './rects.json' with { type: 'json' };
process.chdir(import.meta.dirname);
(async () => {
  const embedded = {};
  for (const k of Object.keys(rects)) {
    const data = await sharp('assets/' + k + '.png')
      .webp({
        quality: k.includes('face') ? 98 : 94,
        alphaQuality: 100,
        effort: 5,
        smartSubsample: true,
      })
      .toBuffer();
    embedded[k] = 'data:image/webp;base64,' + data.toString('base64');
  }
  const engine =
    fs.readFileSync('renderer.js', 'utf8') +
    '\n' +
    `(()=>{const atlas=${JSON.stringify(embedded)}, images={}, api=portraitEngine(images,${JSON.stringify(rects)});
 api.ready=Promise.all(Object.keys(atlas).map(k=>new Promise((resolve,reject)=>{
    const a=new Image();a.onload=()=>{images[k]=a;resolve()};a.onerror=()=>reject(Error('未载入 '+k));a.src=atlas[k];
 })));window.Portrait=api;})();`;
  const html = fs
    .readFileSync('page.html', 'utf8')
    .replace('<!--ENGINE-->', () => engine);
  fs.writeFileSync('修士立绘-换装实验.html', html);
})();
