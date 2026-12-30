import { WORLD_SCENE_IDS, canFastTravel, canUsePortal } from '../core/quests/world-graph.js';
import { getSceneDef } from './scenes.js';

// Keep unknown places anonymous, even when the local gate knows a quest solution.
function closed(hint = '先沿眼前的小路探一探。') {
  return { kind: 'closed', cost: 0, hint };
}

function streetHint(gust) {
  const fire = gust?.noodle === 'open';
  const herbs = gust?.herb === 'open';
  const gate = gust?.gate === 'open' ? '先去过哨。' : '';
  if (fire && herbs) return gate + '此时离街，面棚会烧焦，药包会散落。';
  if (fire) return gate + '此时离街，面棚会烧焦。';
  if (herbs) return gate + '此时离街，药包会散落。';
  return gate;
}

// Only describe travel. The caller walks to the local exit (including the
// south-street checkpoint) or requests fast travel after confirmation.
export function regionAccess(state, preview = false) {
  const story = state?.story;
  const here = story?.scene;
  const busy =
    state?.screen !== 'play' ||
    !state.hero ||
    !WORLD_SCENE_IDS.includes(here) ||
    state.combat?.active ||
    state.activeDialog ||
    state.openPanel ||
    state.dayTransition;
  const portals = preview || busy ? [] : getSceneDef(here).portals;
  const visited = new Set(Array.isArray(story?.visitedScenes) ? story.visitedScenes : []);

  function access(id) {
    if (preview) return { kind: 'visit', cost: 0, hint: '' };
    if (busy) return closed('眼下还走不开。');
    if (id === here) return { kind: 'here', cost: 0, hint: '' };

    // Some links are one-way. Never infer a door from the map's undirected edges.
    const door = portals.find((p) => p.targetScene === id);
    if (door) {
      const route = canUsePortal(state, door.id);
      if (!route.allowed || route.targetScene !== id) {
        if (here === 'courtyard') return closed('上完首课，向老师辞行。');
        if (id === 'ferry-deck') return closed('先去问问船家。');
        return closed('这条路还走不通，先在附近看看。');
      }
      return {
        kind: 'walk',
        portalId: door.id,
        cost: route.timeCost,
        hint: here === 'south-street' && id === 'river-pier' ? streetHint(story.gust) : '',
      };
    }

    // Unlocking a location by hearsay does not count as visiting it.
    if (!visited.has(id)) return closed();
    const trip = canFastTravel(state, id);
    if (!trip.allowed) return closed();
    return { kind: 'fast', cost: trip.timeCost, hint: `快行要花${trip.timeCost}个时段。` };
  }

  return Object.fromEntries(WORLD_SCENE_IDS.map((id) => [id, access(id)]));
}
