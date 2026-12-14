import load from './load.mjs';
import fs from 'node:fs';
import sharp from 'sharp';
process.chdir(import.meta.dirname);
(async () => {
  const { draw, preset, createCanvas } = await load();
  fs.mkdirSync('godot/layers', { recursive: true });
  fs.mkdirSync('portraits', { recursive: true });
  const c = createCanvas(720, 960);
  const write = async (path) => {
    const bytes = await c.encode('png');
    return sharp(bytes).png({ compressionLevel: 7 }).toFile(path);
  };
  for (let i = 0; i < 6; i++) {
    draw(c, preset(0, i), ['bg']);
    await write('godot/layers/bg_' + i + '.png');
    for (let person = 0; person < 2; person++) {
      draw(c, { ...preset(person, i), bg: false });
      await write('portraits/p' + person + '_stage_' + i + '.png');
      for (const part of ['hair', 'back', 'face', 'neck', 'robe']) {
        if ((part === 'face' || part === 'neck') && i > 3) continue;
        draw(c, { ...preset(person, i), face: i % 4 }, [part]);
        await write('godot/layers/p' + person + '_' + part + '_' + i + '.png');
      }
    }
  }
  console.log('Baked 58 aligned layers, 12 transparent portraits');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
