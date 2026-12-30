import { STAGE_WIDTH as W, STAGE_HEIGHT as H } from './scenes.js';

// Inner city streets are in a 2560 × 1440 world. Camera changes never
// alter the floor coordinates, the route, or the size of a step.
export const bounds = {
  sluice: { w: W * 2, h: H * 2, zoom: 1.24 },
  ridge: { w: W * 2, h: H * 2, zoom: 1.24 },
  north: { w: W * 2, h: H * 2, zoom: 1.24 },
  heights: { w: W * 2, h: H * 2, zoom: 1.24 },
  port: { w: W * 2, h: H * 2, zoom: 1.24 },
  inner: { w: W * 2, h: H * 2, zoom: 1.28 },
  west: { w: W, h: H, zoom: 2 },
  city: { w: W, h: H, zoom: 2 },
};
export function frame(area, point, zoom, elevation = 0.56) {
  const { w, h } = bounds[area];
  const x = Math.max(W - w * zoom, Math.min(0, W / 2 - point.x * zoom));
  const y = Math.max(H - h * zoom, Math.min(0, H * elevation - point.y * zoom));
  return { x, y, zoom };
}

export function follow(area, hero, overview) {
  const { w, zoom } = bounds[area];
  // Look up towards the double roof while approaching the western gate.
  // Let the street return to centre gradually when walking away.
  const gate = area === 'west' ? Math.max(0, 1 - Math.hypot(hero.x - 507, hero.y - 297) / 230) : 0;
  // Let the whole theatre and the aisle at the player's feet share a frame.
  const theatre = area === 'north' ? Math.max(0, 1 - Math.hypot(hero.x-894,hero.y-778)/550) : 0;
  return frame(area, hero, overview ? W / w : zoom - .27*theatre, .56 + .28*gate + .16*theatre);
}

export function project(camera, p) {
  return { x: p.x * camera.zoom + camera.x, y: p.y * camera.zoom + camera.y };
}

export function unproject(camera, p) {
  return { x: (p.x - camera.x) / camera.zoom, y: (p.y - camera.y) / camera.zoom };
}

// Interpolate both offset and scale with the same weight. Both frames
// already cover the screen, so their blend cannot expose the map edges.
export function blend(from, to, t) {
  if (!from || t >= 1) return to;
  const a = t * t * (3 - 2 * t);
  const mix = (u, v) => u + (v - u) * a;
  return { x: mix(from.x, to.x), y: mix(from.y, to.y), zoom: mix(from.zoom, to.zoom) };
}
