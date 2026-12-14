import portraitEngine from './renderer.js';
import { loadImage, createCanvas } from '@napi-rs/canvas';
import rects from './rects.json' with { type: 'json' };
export default async function load() {
  const images = {};
  for (const k of Object.keys(rects))
    images[k] = await loadImage(import.meta.dirname + '/assets/' + k + '.png');
  return { ...portraitEngine(images, rects), createCanvas };
}
