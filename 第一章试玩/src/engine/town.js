import { createNavigator } from './navigation.js';
import { INNER_SCALE as S, roadBuilder } from './region-roads.js';
import { north } from './north.js';
import { heights } from './heights.js';
import { port } from './port.js';
import { sluice } from './sluice.js';
import { ridge } from './ridge.js';
import { OLD_EXITS } from './old-exits.js';

export const neighbourhoods = { north, heights, port, sluice, ridge };
// Direction on the local street, even when a winding path leads around a slope.
const hillside = {
  'sluice-north':'west', 'north-sluice':'east', 'sluice-heights':'north',
  'heights-sluice':'east', 'sluice-city':'south', 'city-sluice':'north',
  'ridge-heights':'east', 'heights-ridge':'west', 'ridge-west':'south',
  'west-ridge':'north', 'ridge-port':'west', 'port-ridge':'north',
};
export function streetHeading(p) {
  if (!p.link) return '';
  if (hillside[p.id]) return hillside[p.id];
  const [from, to] = p.id.split('-');
  if (to === 'north') return from === 'heights' ? 'south' : 'north';
  return {heights:'north', inner:'south', port:'west'}[to] || 'east';
}
export const addedSites = {
  ...OLD_EXITS,
  ...Object.fromEntries(Object.entries(neighbourhoods).map(([area, data]) => [
    area, data.sites.map(({ x, y, u, v, w, h, ...rest }) => ({
      ...rest, x: x*S, y: y*S, lamp: { x: u*S, y: v*S }, width: w*S, height: h*S,
    })),
  ])),
};

export function townFloor(area, inset = 0) {
  const { walkable, square, road } = roadBuilder(inset, S);
  function rect(x1, y1, x2, y2) {
    square((x1+x2)/2, (y1+y2)/2, x1,y1, x2,y1, x2,y2, x1,y2);
  }
  neighbourhoods[area].roads({ road, rect });
  return { width: 2560, height: 1440, walkable };
}

export function townNav(area) {
  const floor = createNavigator(townFloor(area));
  const path = createNavigator(townFloor(area, 2.7));
  return { ...floor, findPath: path.findPath, nearestWalkable: path.nearestWalkable };
}

// The previous linear, east-to-west depth cannot represent a trip around
// the wall. Keep only the simple path home, but remember the exact foot
// position for an immediate reversal through the very same gate.
export function takePassage(state, exit, arrival, next) {
  const here = { ...state.hero, id: exit.id, area: state.district };
  const back = state.entries.findIndex(p => p.area === next);
  const previous = state.returning?.id === arrival.id ? state.returning : state.entries[back];
  if (next === 'city') state.entries.length = 0;
  else if (back >= 0) state.entries.length = back;
  else state.entries.push(here);
  state.returning = here;
  return previous?.id === arrival.id ? previous : arrival;
}

// An atlas pin points to the next real doorway. No jumps across private
// courtyards, blocked story routes or loading boundaries.
export function firstGate(sites, access, from, to, hero) {
  const owner = new Map();
  for (const [area, points] of Object.entries(sites)) {
    for (const p of points) owner.set(p.id, area);
  }
  const queue = [{ area: from }];
  const seen = new Set([from]);
  for (const { area, first } of queue) {
    const exits = sites[area].filter(p => p.link && access[p.id]?.kind === 'cross');
    if (area === from) {
      const distance = p => Math.hypot(p.x - hero.x, p.y - hero.y);
      exits.sort((a,b) => distance(a) - distance(b));
    }
    for (const p of exits) {
      const next = owner.get(p.link);
      if (!next || seen.has(next)) continue;
      if (next === to) return first || p;
      seen.add(next);
      queue.push({ area: next, first: first || p });
    }
  }
  return null;
}
