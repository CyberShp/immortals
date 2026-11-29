import { Sprite, Texture } from 'pixi.js';
import foreground from './world-v4-foreground.json';
import { V4 } from './world-v4';

// Keep the original painted canopy precisely registered with the background.
// Only pixels overlapping a walking disciple or a nearer model need this layer.
export async function loadCanopies(base: string) {
  type Shift = { dx?: number; dy?: number; hidden?: boolean };
  const registration: { trees?: Record<string, Shift> } = await fetch(
    base + 'architecture/environment.json',
  )
    .then(async (r) =>
      r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : {},
    )
    .catch(() => ({}));
  const definitions = foreground.objects
    .filter((f) => /^(tree_T[1-5]|gate_pine)\.png$/.test(f.filename))
    .map((f) => ({
      id: f.filename.slice(0, -4),
      path: 'world-v4/fg/' + f.filename.replace('.png', '.webp'),
      crop: f.bbox,
      x: V4.offset[0] + f.bbox[0],
      y: V4.offset[1] + f.bbox[1],
      z: f.sort_baseline_y_world,
    }));
  definitions.push({
    id: 'cliff_pine',
    path: 'world-v4/props/cliff-pine-crown.png',
    crop: [0, 0, 160, 85],
    x: 1717,
    y: 1528,
    z: 1655,
  });
  const result = [];
  // Decode the source-aligned layers one at a time and upload only their cropped
  // canopy bounds. The source canvases are 3600×1920 with mostly empty pixels.
  for (const def of definitions) {
    const shift = registration.trees?.[def.id];
    if (shift?.hidden) continue;
    const response = await fetch(base + def.path);
    if (!response.ok) continue;
    const [x0, y0, x1, y1] = def.crop;
    const bitmap = await createImageBitmap(
      await response.blob(),
      x0,
      y0,
      x1 - x0,
      y1 - y0,
    );
    const texture = Texture.from(bitmap);
    const sprite = new Sprite(texture);
    sprite.position.set(def.x + (shift?.dx ?? 0), def.y + (shift?.dy ?? 0));
    sprite.zIndex = def.z + (shift?.dy ?? 0);
    sprite.label = 'canopy:' + def.id;
    sprite.eventMode = 'none';
    result.push({ sprite, bitmap, texture });
  }
  return result;
}
