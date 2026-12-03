import { createOutsidePainting } from './painting.js';
import { clipSceneActors } from './foreground.js';
import {
  loadActorAtlas,
  drawActorSprite,
  roofShade,
  standingHeight,
} from './actors.js';
import { drawSceneWater } from './water.js';
import { createSceneLife } from './life.js';
import { inspectedHerb } from './scene-work.js';

const herbActionDuration = 1.5;

// World distances use a plate width of 1,000 units and square world units.
// Authored y coordinates are normalized to the plate height.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a, b, t) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
const motionKeys = new Map([
  ['ArrowLeft', [-1, 0]],
  ['a', [-1, 0]],
  ['ArrowRight', [1, 0]],
  ['d', [1, 0]],
  ['ArrowUp', [0, -1]],
  ['w', [0, -1]],
  ['ArrowDown', [0, 1]],
  ['s', [0, 1]],
]);

function closestOnSegment(point, start, end) {
  const dx = end.x - start.x,
    dy = end.y - start.y,
    lengthSq = dx * dx + dy * dy;
  const t = lengthSq
    ? clamp(
        ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSq,
        0,
        1,
      )
    : 0;
  return mix(start, end, t);
}

function containsPoint(patch, point) {
  // Convex floor pieces accept either winding. The tolerance is below a source pixel.
  let positive = false,
    negative = false;
  for (const [a, b] of patch.sides) {
    const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
    const tolerance = 0.0005 * distance(a, b);
    if (cross > tolerance) positive = true;
    if (cross < -tolerance) negative = true;
    if (positive && negative) return false;
  }
  return true;
}

function graphFor(scene, aspect) {
  const nodes = new Map(
    Object.entries(scene.nodes).map(([id, [x, y]]) => [
      id,
      { x, y: y * aspect },
    ]),
  );
  const links = new Map([...nodes.keys()].map((id) => [id, []]));
  const surfacesAt = new Map([...nodes.keys()].map((id) => [id, []]));
  function connect(a, b, area) {
    const start = nodes.get(a),
      end = nodes.get(b);
    if (!start || !end)
      throw new Error('场景道路的端点不存在：' + [a, b].join(' / '));
    const length = distance(start, end);
    if (!length) throw new Error('场景道路长度为零：' + [a, b].join(' / '));
    const edge = { a, b, start, end, length, area };
    links.get(a).push(edge);
    links.get(b).push(edge);
    return edge;
  }
  for (const [index, [a, b, width]] of scene.edges.entries()) {
    const road = connect(a, b);
    road.uphill = scene.uphillEdges?.includes(index);
    road.portals = [a, b];
    road.radius = Math.max(0.3, (width || 14) / 2 - (scene.footRadius ?? 1.5));
    road.neighbors = new Set();
    surfacesAt.get(a).push(road);
    surfacesAt.get(b).push(road);
  }
  // The same floor polygons supply both manual collision and line-of-sight shortcuts
  // for the route finder. Their corner nodes also act as portals along a shared rim.
  const pointKey = ({ x, y }) => x.toFixed(4) + ',' + y.toFixed(4);
  const at = new Map([...nodes].map(([id, p]) => [pointKey(p), id]));
  const patches = (scene.patches || []).map((polygon) => {
    const vertices = polygon.map(([x, y]) => ({ x, y: y * aspect }));
    const sides = vertices.map((v, i) => [
      v,
      vertices[(i + 1) % vertices.length],
    ]);
    const winding = Math.sign(
      sides.reduce((sum, [a, b]) => sum + a.x * b.y - a.y * b.x, 0),
    );
    const patch = { sides, winding, neighbors: new Set(), portals: [] };
    if (vertices.length < 3 || !vertices.every((p) => containsPoint(patch, p)))
      throw new Error('可步行地面必须是凸多边形');
    for (const vertex of vertices) {
      const key = pointKey(vertex);
      if (at.has(key)) continue;
      const id = 'ground:' + key;
      nodes.set(id, vertex);
      links.set(id, []);
      surfacesAt.set(id, []);
      at.set(key, id);
    }
    return patch;
  });
  for (const patch of patches) {
    for (const [id, p] of nodes) {
      if (!containsPoint(patch, p)) continue;
      for (const other of patch.portals) connect(other, id, patch);
      patch.portals.push(id);
      surfacesAt.get(id).push(patch);
    }
  }
  for (const incident of surfacesAt.values()) {
    for (const surface of incident)
      for (const next of incident)
        if (next !== surface) surface.neighbors.add(next);
  }
  // Convex seams are drawing subdivisions within a single terrace. A short road
  // that starts in one piece can leave through its neighbour without an extra
  // graph node right on that artificial seam. A bridge with no terrace entrance
  // remains on its own layer.
  const unjoined = new Set(patches);
  for (const first of unjoined) {
    const terrace = new Set([first]),
      approaches = new Set();
    for (const piece of terrace) {
      unjoined.delete(piece);
      for (const adjacent of piece.neighbors) {
        if (adjacent.sides) terrace.add(adjacent);
        else approaches.add(adjacent);
      }
    }
    for (const piece of terrace) {
      for (const road of approaches) {
        piece.neighbors.add(road);
        road.neighbors.add(piece);
      }
    }
  }
  const components = new Map();
  for (const id of nodes.keys()) {
    if (components.has(id)) continue;
    const component = {
      surfaces: new Set(),
      places: [],
      placeIds: [],
      region: 'main',
    };
    const pending = [id];
    components.set(id, component);
    while (pending.length) {
      const current = pending.pop();
      for (const edge of links.get(current)) {
        const surface = edge.area || edge;
        surface.component = component;
        component.surfaces.add(surface);
        const next = edge.a === current ? edge.b : edge.a;
        if (components.has(next)) continue;
        components.set(next, component);
        pending.push(next);
      }
    }
  }
  for (const place of scene.places || []) {
    const component = components.get(place.node);
    if (!component) continue;
    component.places.push(place);
    component.placeIds.push(place.id);
    if (place.region) component.region = place.region;
  }
  return { nodes, links, surfacesAt };
}

function project(point, edge) {
  if (edge.sides) {
    let allowed = point,
      gap = 0;
    if (!containsPoint(edge, point)) {
      gap = Infinity;
      for (const [a, b] of edge.sides) {
        const boundary = closestOnSegment(point, a, b),
          d = distance(point, boundary);
        if (d < gap) {
          allowed = boundary;
          gap = d;
        }
      }
    }
    return { edge, center: allowed, allowed, gap, outside: gap };
  }
  const center = closestOnSegment(point, edge.start, edge.end);
  const gap = distance(point, center);
  const allowed =
    gap > edge.radius ? mix(center, point, edge.radius / gap) : point;
  return {
    edge,
    center,
    allowed,
    gap,
    outside: Math.max(0, gap - edge.radius),
  };
}

// A foot can change surfaces only where physically overlapping surfaces are also
// joined by a mapped portal. An overpass and the road beneath never share one.
function localSurfaces(position, current) {
  const local = new Set([current]);
  for (const surface of local) {
    for (const next of surface.neighbors) {
      if (!local.has(next) && project(position, next).outside <= 0.001)
        local.add(next);
    }
  }
  return local;
}

function nearestProjection(point, edges) {
  let best;
  for (const edge of edges) {
    const hit = project(point, edge);
    if (
      !best ||
      hit.outside < best.outside - 0.0001 ||
      (Math.abs(hit.outside - best.outside) < 0.0001 && hit.gap < best.gap)
    )
      best = hit;
  }
  return best;
}

// A single footstep can reach a seam mid-frame. Spend the rest of that
// step on the next floor instead of requiring the player to steer onto a vertex.
function moveFoot(position, wish, current) {
  let hit = nearestProjection(wish, localSurfaces(position, current));
  while (hit.outside > 0.0001) {
    const next = nearestProjection(wish, localSurfaces(hit.allowed, hit.edge));
    if (next.outside >= hit.outside - 0.0001) break;
    hit = next;
  }
  return hit;
}

// Clip the desired straight walk to one convex piece of a paved terrace.
function floorInterval(start, end, patch) {
  let enter = 0,
    exit = 1;
  for (const [a, b] of patch.sides) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const side = patch.winding * (dx * (start.y - a.y) - dy * (start.x - a.x));
    const delta =
      patch.winding * (dx * (end.y - start.y) - dy * (end.x - start.x));
    if (Math.abs(delta) < 1e-9) {
      if (side < -0.0005 * Math.hypot(dx, dy)) return null;
    } else {
      const crossing = -side / delta;
      if (delta > 0) enter = Math.max(enter, crossing);
      else exit = Math.min(exit, crossing);
      if (enter > exit + 1e-7) return null;
    }
  }
  return { enter, exit };
}

function acrossTerrace(start, end, starts, ends) {
  const intervals = new Map(),
    previous = new Map();
  const queue = [];
  for (const floor of starts) {
    if (!floor.sides) continue;
    const span = floorInterval(start, end, floor);
    if (!span) continue;
    intervals.set(floor, span);
    previous.set(floor, { at: 0 });
    queue.push(floor);
  }
  for (let i = 0; i < queue.length; i++) {
    const floor = queue[i],
      reach = intervals.get(floor).exit;
    if (reach >= 1 - 1e-7 && ends.has(floor)) {
      const points = [{ ...end, edge: floor }];
      let link = previous.get(floor);
      while (link.from) {
        points.push({ ...mix(start, end, link.at), edge: link.from });
        link = previous.get(link.from);
      }
      return points.reverse();
    }
    for (const next of floor.neighbors) {
      if (!next.sides || previous.has(next)) continue;
      if (!intervals.has(next))
        intervals.set(next, floorInterval(start, end, next));
      const span = intervals.get(next);
      if (!span) continue;
      const at = Math.max(previous.get(floor).at, span.enter);
      if (at > reach + 1e-7 || at > span.exit + 1e-7) continue;
      previous.set(next, { from: floor, at });
      queue.push(next);
    }
  }
  return null;
}

// All points on a convex floor (or inside the same road capsule) can see one
// another. For longer journeys, enter and leave through the connected portals.
function findRoute(graph, source, target, limit = Infinity) {
  const waypoint = (p, edge) => ({ x: p.x, y: p.y, edge });
  if (distance(source.allowed, target.allowed) > limit) return [];
  const starts = localSurfaces(source.allowed, source.edge);
  const ends = localSurfaces(target.allowed, target.edge);
  for (const surface of starts) {
    if (ends.has(surface)) return [waypoint(target.allowed, surface)];
  }
  const direct = acrossTerrace(source.allowed, target.allowed, starts, ends);
  if (direct) return direct;
  const costs = new Map(),
    previous = new Map(),
    firstSurface = new Map();
  for (const surface of starts) {
    for (const id of surface.portals) {
      const d = distance(source.allowed, graph.nodes.get(id));
      if (d >= (costs.get(id) ?? Infinity) || d > limit) continue;
      costs.set(id, d);
      firstSurface.set(id, surface);
    }
  }
  // The detailed beds add many portals. Once Dijkstra settles a portal,
  // its distance stays final; only compare the still-open frontier.
  const frontier = new Map(costs);
  while (frontier.size) {
    let current = null,
      cost = Infinity;
    for (const [id, candidate] of frontier) {
      if (candidate < cost) {
        cost = candidate;
        current = id;
      }
    }
    frontier.delete(current);
    for (const edge of graph.links.get(current)) {
      const next = edge.a === current ? edge.b : edge.a;
      const candidate = cost + edge.length;
      if (candidate <= limit && candidate < (costs.get(next) ?? Infinity)) {
        costs.set(next, candidate);
        frontier.set(next, candidate);
        previous.set(next, { id: current, edge });
      }
    }
  }
  let last = null,
    end = null,
    length = Infinity;
  for (const surface of ends) {
    for (const id of surface.portals) {
      const cost =
        (costs.get(id) ?? Infinity) +
        distance(graph.nodes.get(id), target.allowed);
      if (cost <= limit && cost < length) {
        last = id;
        end = surface;
        length = cost;
      }
    }
  }
  if (last === null) return [];
  const points = [waypoint(target.allowed, end)];
  for (let id = last; id !== undefined;) {
    const parent = previous.get(id);
    points.push(
      waypoint(
        graph.nodes.get(id),
        parent ? parent.edge.area || parent.edge : firstSurface.get(id),
      ),
    );
    id = parent?.id;
  }
  return points.reverse();
}

function makePlate(scene, artwork) {
  const bitmap = new Image();
  bitmap.decoding = 'async';
  let resolveReady;
  const ready = new Promise((resolve) => {
    resolveReady = resolve;
  });
  const plate = {
    scene,
    bitmap,
    ready,
    graph: null,
    aspect: 1,
    loaded: false,
    clipActor: null,
  };
  bitmap.onload = () => {
    plate.aspect = bitmap.naturalHeight / bitmap.naturalWidth;
    try {
      plate.graph = graphFor(scene, plate.aspect);
      plate.clipActor = clipSceneActors(scene, plate.aspect);
      plate.loaded = Boolean(plate.graph.links.get(scene.spawn)?.length);
    } catch (error) {
      console.error(error);
    }
    resolveReady(plate.loaded);
  };
  bitmap.onerror = () => resolveReady(false);
  bitmap.src = artwork[scene.id];
  return plate;
}

function plainSprite(ctx, size, stride, back, flip) {
  ctx.save();
  ctx.scale(((flip ? -1 : 1) * size) / 30, size / 30);
  const path = (points, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2)
      ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = '#312d29';
  ctx.fillRect(-4, -4, 3, 3 + stride);
  ctx.fillRect(1, -4, 3, 3 - stride);
  path(
    [
      -3, -21, 3, -21, 5, -16, 6, -10, 4, -11, 5, -3, -5, -3, -4, -11, -6, -10,
      -5, -16,
    ],
    '#233b3d',
  );
  path(
    [-2, -20, 0, -19, 3, -21, 3, -15, 1, -13, 3, -4, -3, -4, -2, -15, -4, -16],
    '#a4ada0',
  );
  path([-3, -21, 2, -19, -1, -15, -3, -15], '#d8d2b9');
  ctx.fillStyle = '#805c3e';
  ctx.fillRect(-3, -14, 6, 2);
  ctx.fillStyle = '#332b26';
  ctx.fillRect(-3.5, -27, 6.5, 7);
  if (!back) {
    ctx.fillStyle = '#d2aa86';
    ctx.fillRect(-2, -25, 4.6, 4.5);
  }
  ctx.fillStyle = '#292b27';
  ctx.fillRect(-3, -29, 5, 3);
  ctx.fillStyle = '#ceae65';
  ctx.fillRect(-4, -28, 6, 0.9);
  ctx.restore();
}

export function startGame(
  canvas,
  scenes,
  artwork,
  { onUpdate = () => {}, onNotice = () => {} } = {},
) {
  const ctx = canvas.getContext('2d');
  const actorAtlas = loadActorAtlas();
  const drawLife = createSceneLife(actorAtlas);
  const plates = new Map();
  const outsidePainting = createOutsidePainting();
  const listeners = new AbortController();
  const listen = (target, type, fn, options) =>
    target.addEventListener(type, fn, { ...options, signal: listeners.signal });
  const held = new Set(),
    pointers = new Map();
  const motionPreference = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  );
  let reducedMotion = motionPreference.matches;
  listen(motionPreference, 'change', (event) => {
    reducedMotion = event.matches;
    dirty = true;
  });
  let sceneId = '',
    plate = null,
    position = { x: 0, y: 0 },
    currentEdge = null,
    route = [];
  let screenW = 0,
    screenH = 0,
    pixelRatio = 1;
  let camera = { x: 500, y: 350, scale: 1 },
    zoomFactor = 1,
    mapMode = false;
  let motionZoom = 1,
    lastMotion = -Infinity,
    panCenter = null;
  const stick = { x: 0, y: 0 };
  let nearest = null,
    near = null,
    destination = null,
    requestedPlace = null,
    walking = false;
  let dirY = -1,
    faceLeft = false,
    gait = 0,
    marker = null;
  let time = 0,
    transition = 0,
    lastMessage = '',
    lastMessageAt = -10;
  let frameId = 0,
    lastFrame = 0,
    lastSent = -10,
    lastPaint = -10,
    dirty = true,
    ready = false,
    stopped = false;
  let ambientMotionVisible = false;
  let sceneSwitch = 0,
    switching = false,
    suspended = true,
    pinch = null;

  let actionUntil = -Infinity,
    tendOnArrival = false;

  function getState() {
    return {
      sceneId,
      title: plate?.scene.title ?? '',
      sceneTitle: plate?.scene.title ?? '',
      nearestId: nearest?.id ?? null,
      nearestPlace: nearest,
      nearPlace: near,
      walking,
      overview: mapMode,
      destination,
      destinationId: destination,
      ready,
      zoom: zoomFactor,
      cameraZoom: ready && !mapMode ? camera.scale / restScale() : 1,
      cameraScale: camera.scale,
      cameraCenter: [camera.x, camera.y / (plate?.aspect || 1)],
      panned: Boolean(panCenter),
      position: [position.x, position.y / (plate?.aspect || 1)],
      region: nearest?.region ?? currentEdge?.component.region ?? 'main',
      reachablePlaceIds: currentEdge?.component.placeIds ?? [],
    };
  }
  function publish(force = false) {
    if (!force && (!dirty || time - lastSent < 0.12)) return;
    lastSent = time;
    dirty = false;
    onUpdate(getState());
  }
  function notice(text) {
    if (text && (text !== lastMessage || time - lastMessageAt > 1.8)) {
      lastMessage = text;
      lastMessageAt = time;
      onNotice(text);
    }
  }
  function withinReach(place) {
    if (!place) return false;
    const radius =
      place.range ??
      plate.scene.interactRadius ??
      (plate.scene.kind === 'outdoor' ? 11 : 17);
    const node = plate.graph.nodes.get(place.node);
    if (!node || distance(position, node) > radius) return false;
    if (currentEdge.portals.includes(place.node)) return true;
    const approach = plate.graph.surfacesAt.get(place.node)[0];
    return (
      findRoute(
        plate.graph,
        project(position, currentEdge),
        project(node, approach),
        radius,
      ).length > 0
    );
  }
  function nearPlaces() {
    if (!ready) {
      nearest = null;
      near = null;
      return;
    }
    let best = null,
      bestDistance = Infinity,
      door = null,
      doorDistance = Infinity;
    for (const place of currentEdge.component.places) {
      const node = plate.graph.nodes.get(place.node);
      if (!node) continue;
      const d = distance(position, node);
      if (d < bestDistance) {
        best = place;
        bestDistance = d;
      }
      if (place.enter && d < doorDistance && withinReach(place)) {
        door = place;
        doorDistance = d;
      }
    }
    const requested =
      !walking &&
      requestedPlace &&
      currentEdge.component.places.find((p) => p.id === requestedPlace);
    const candidate = withinReach(requested)
      ? requested
      : (door ?? (withinReach(best) ? best : null));
    if (nearest !== best || near !== candidate) dirty = true;
    nearest = best;
    near = candidate;
  }
  function restScale() {
    // Frame distance is specified as the fraction of the painted width seen at rest.
    const outside = sceneId === 'outside',
      portrait = screenH > screenW;
    const widthFraction = outside
      ? portrait
        ? 0.32
        : 0.6
      : portrait
        ? 0.48
        : 0.84;
    const frame = Math.max(
      (screenW / (1000 * widthFraction)) * zoomFactor,
      screenW / 1000,
      screenH / (plate.aspect * 1000),
    );
    if (!outside) return frame;
    // Ease closer along the terrace so individual beds are legible on arrival.
    // Position is ground space, independent of the display's pixel ratio.
    const distanceToBeds = Math.hypot(
      position.x * 0.96 - inspectedHerb[0],
      position.y * 0.96 - inspectedHerb[1],
    );
    const approach = clamp(1 - distanceToBeds / 95, 0, 1);
    const weight = approach * approach * (3 - 2 * approach);
    return frame * (1 + (portrait ? 0.32 : 0.17) * weight);
  }
  function clampCenter(value, length, visible) {
    return visible >= length
      ? length / 2
      : clamp(value, visible / 2, length - visible / 2);
  }
  function boundedCenter(x, y, scale) {
    return {
      x: clampCenter(x, 1000, screenW / scale),
      y: clampCenter(y, 1000 * plate.aspect, screenH / scale),
    };
  }
  function updateCamera(dt, immediate = false) {
    const old = { ...camera };
    if (walking) lastMotion = time;
    const boost = !mapMode && !panCenter && time - lastMotion < 0.42 ? 1.15 : 1;
    const damping = (rate) => (immediate ? 1 : 1 - Math.exp(-rate * dt));
    motionZoom +=
      (boost - motionZoom) * damping(boost > motionZoom ? 7.0 : 6.0);
    if (Math.abs(boost - motionZoom) < 0.00015) motionZoom = boost;
    const height = plate.aspect * 1000;
    const targetScale = mapMode
      ? Math.min(screenW / 1000, screenH / height)
      : restScale() * motionZoom;
    // Interpolate manual framing and mode switches as well as the walking zoom.
    camera.scale += (targetScale - camera.scale) * damping(19);
    if (Math.abs(camera.scale - targetScale) < 0.00004)
      camera.scale = targetScale;
    const target = mapMode ? { x: 500, y: height / 2 } : panCenter || position;
    const center = boundedCenter(target.x, target.y, camera.scale),
      follow = damping(11);
    const next = boundedCenter(
      camera.x + (center.x - camera.x) * follow,
      camera.y + (center.y - camera.y) * follow,
      camera.scale,
    );
    camera.x = next.x;
    camera.y = next.y;
    return (
      Math.abs(old.x - camera.x) * camera.scale > 0.003 ||
      Math.abs(old.y - camera.y) * camera.scale > 0.003 ||
      Math.abs(old.scale - camera.scale) * 1000 > 0.004
    );
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const nextRatio = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));
    if (
      rect.width === screenW &&
      rect.height === screenH &&
      nextRatio === pixelRatio
    )
      return;
    screenW = rect.width;
    screenH = rect.height;
    pixelRatio = nextRatio;
    canvas.width = Math.round(screenW * pixelRatio);
    canvas.height = Math.round(screenH * pixelRatio);
    if (ready) updateCamera(0, true);
    dirty = true;
  }
  function toScreen(p) {
    const x =
      Math.round((screenW / 2 - camera.x * camera.scale) * pixelRatio) /
      pixelRatio;
    const y =
      Math.round((screenH / 2 - camera.y * camera.scale) * pixelRatio) /
      pixelRatio;
    return { x: x + p.x * camera.scale, y: y + p.y * camera.scale };
  }
  function toWorld(p) {
    const origin = toScreen({ x: 0, y: 0 });
    return {
      x: (p.x - origin.x) / camera.scale,
      y: (p.y - origin.y) / camera.scale,
    };
  }
  function worldToScreen(x, y) {
    if (typeof x === 'object' && x) {
      y = x.y ?? x[1];
      x = x.x ?? x[0];
    }
    return ready ? toScreen({ x, y: y * plate.aspect }) : null;
  }
  function screenToWorld(x, y) {
    if (typeof x === 'object' && x) {
      y = x.y ?? x[1];
      x = x.x ?? x[0];
    }
    if (!ready) return null;
    const p = toWorld({ x, y });
    return { x: p.x, y: p.y / plate.aspect };
  }
  function followPlayer() {
    if (mapMode || panCenter) {
      mapMode = false;
      panCenter = null;
      dirty = true;
    }
  }
  function steer(x = 0, y = 0) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const size = Math.hypot(x, y);
    if (size < 0.035 || suspended || !ready || switching) {
      stick.x = stick.y = 0;
      return;
    }
    const norm = Math.max(size, 1);
    stick.x = x / norm;
    stick.y = y / norm;
    if (route.length || destination || requestedPlace) resetTravel();
    followPlayer();
  }
  function resolveNode(scenePlate, key) {
    if (key == null) return null;
    const node = String(key);
    return scenePlate.graph.nodes.has(node)
      ? node
      : scenePlate.scene.places.find((p) => p.id === node)?.node;
  }
  function resetTravel() {
    tendOnArrival = false;
    actionUntil = -Infinity;
    route = [];
    walking = false;
    destination = null;
    requestedPlace = null;
    marker = null;
    dirty = true;
  }
  async function loadScene(nextId, nodeId) {
    if (scenes[nextId] && !plates.has(nextId))
      plates.set(nextId, makePlate(scenes[nextId], artwork));
    const nextPlate = plates.get(nextId);
    if (!nextPlate) {
      notice('这里暂时无法进入');
      return false;
    }
    const token = ++sceneSwitch;
    switching = true;
    held.clear();
    stick.x = stick.y = 0;
    resetTravel();
    const loaded = await nextPlate.ready;
    if (token !== sceneSwitch || stopped) return false;
    switching = false;
    if (!loaded) {
      notice('场景未能载入，请刷新后重试');
      return false;
    }
    const previousScene = sceneId;
    plate = nextPlate;
    sceneId = nextId;
    const spawnId = resolveNode(plate, nodeId) ?? plate.scene.spawn;
    requestedPlace =
      plate.scene.places.find(
        (p) => p.node === spawnId && p.enter === previousScene,
      )?.id || null;
    position = { ...plate.graph.nodes.get(spawnId) };
    currentEdge = plate.graph.surfacesAt.get(spawnId)[0];
    ready = true;
    zoomFactor = 1;
    motionZoom = 1;
    lastMotion = -Infinity;
    panCenter = null;
    mapMode = false;
    pinch = null;
    pointers.clear();
    transition = reducedMotion ? 0 : 0.24;
    nearPlaces();
    resize();
    updateCamera(0, true);
    dirty = true;
    draw();
    publish(true);
    return true;
  }
  function stopAtDestination() {
    if (tendOnArrival) actionUntil = time + herbActionDuration;
    tendOnArrival = false;
    route = [];
    walking = false;
    destination = null;
    dirty = true;
    nearPlaces();
  }
  function walkTo(target, id = null) {
    if (!ready || switching || !target) return false;
    const source = project(position, currentEdge);
    const path = findRoute(plate.graph, source, target);
    if (!path.length) {
      notice('此处没有相通的山路');
      return false;
    }
    tendOnArrival = false;
    actionUntil = -Infinity;
    held.clear();
    stick.x = stick.y = 0;
    followPlayer();
    route = [];
    let last = position;
    for (const point of path) {
      if (distance(last, point) > 0.04) {
        route.push(point);
        last = point;
      }
    }
    requestedPlace = id;
    destination = route.length ? id : null;
    walking = Boolean(route.length);
    marker = { point: target.allowed, start: time };
    if (!walking) nearPlaces();
    dirty = true;
    publish(true);
    return true;
  }
  function go(id) {
    if (!ready) return false;
    const place = (plate.scene.places || []).find((p) => p.id === id);
    const node = plate.graph.nodes.get(place?.node ?? id);
    if (!node) return false;
    const edge = plate.graph.surfacesAt.get(place?.node ?? id)?.[0];
    if (!edge) return false;
    return walkTo(project(node, edge), place?.id ?? id);
  }
  function inspectHerbs() {
    if (
      sceneId !== 'outside' ||
      near?.id !== 'herbs' ||
      suspended ||
      switching ||
      walking
    )
      return;
    // An inspection can start anywhere within reach. Use the same walking
    // surface to reach the stalk before the hand touches it.
    const workSpot = plate.graph.nodes.get(near.node);
    if (distance(position, workSpot) <= 0.4) {
      marker = null;
      actionUntil = time + herbActionDuration;
      dirty = true;
    } else if (go('herbs')) {
      tendOnArrival = true;
    }
  }
  function enter(id) {
    if (!ready || suspended || switching || walking) return false;
    const through = id
      ? currentEdge.component.places.find((p) => p.id === id)
      : near;
    if (!through?.enter) return false;
    if (!withinReach(through)) return false;
    const reverse = scenes[through.enter]?.places?.find(
      (p) => p.enter === sceneId,
    );
    loadScene(
      through.enter,
      through.arrivalNode ?? through.arrivalPlace ?? reverse?.node,
    );
    return true;
  }
  function overview(value) {
    if (!ready) return false;
    mapMode = typeof value === 'boolean' ? value : !mapMode;
    panCenter = null;
    dirty = true;
    publish(true);
    return mapMode;
  }
  function zoom(delta) {
    if (!ready || !Number.isFinite(delta) || !delta) return;
    if (mapMode && delta < 0) return;
    if (mapMode) {
      mapMode = false;
      zoomFactor = 0.8;
    }
    const next = clamp(zoomFactor * Math.pow(1.22, delta), 0.7, 2.5);
    if (zoomFactor === next && delta < 0) overview(true);
    zoomFactor = next;
    dirty = true;
  }
  function recenter() {
    if (!ready) return;
    zoomFactor = 1;
    followPlayer();
    dirty = true;
    publish(true);
  }
  function orient(dx, dy, moved) {
    if (Math.abs(dy) > moved * 0.16) dirY = Math.sign(dy);
    if (Math.abs(dx) > moved * 0.16) faceLeft = dx < 0;
    gait += moved / (plate.scene.kind === 'outdoor' ? 2.4 : 5);
  }
  function advance(dt) {
    let x = stick.x,
      y = stick.y;
    for (const key of held) {
      const v = motionKeys.get(key);
      x += v[0];
      y += v[1];
    }
    const speed =
      plate.scene.speed ?? (plate.scene.kind === 'outdoor' ? 64 : 103);
    if (x || y) {
      actionUntil = -Infinity;
      if (route.length || destination) resetTravel();
      const norm = Math.max(1, Math.hypot(x, y)),
        step = dt * speed;
      const wish = {
        x: position.x + (x / norm) * step,
        y: position.y + (y / norm) * step,
      };
      // On the switchback, forward follows the ascent around the stone rails.
      // Explicit sideways input still lets the player steer across the bridge.
      let guide;
      if (x === 0 && y < 0 && currentEdge.uphill) {
        const nearby = localSurfaces(position, currentEdge);
        guide = [...nearby].find(
          (edge) =>
            edge.uphill &&
            distance(position, edge.end) > 0.02 &&
            (edge === currentEdge || distance(position, edge.start) <= 0.02),
        );
      }
      const hit = guide
        ? project(
            mix(
              position,
              guide.end,
              Math.min(
                1,
                (step * Math.min(1, -y)) / distance(position, guide.end),
              ),
            ),
            guide,
          )
        : moveFoot(position, wish, currentEdge);
      const moved = distance(position, hit.allowed);
      if (moved > 0.015) {
        orient(hit.allowed.x - position.x, hit.allowed.y - position.y, moved);
        position = { ...hit.allowed };
        currentEdge = hit.edge;
      }
      walking = moved > 0.015;
      dirty = true;
      return;
    }
    if (!route.length) {
      if (walking) {
        walking = false;
        dirty = true;
      }
      return;
    }
    let budget = speed * dt;
    while (route.length && budget > 0) {
      const target = route[0],
        d = distance(position, target),
        step = Math.min(d, budget);
      if (d > 0.0001) {
        // Overlapping bridges and lower paths may share pixels but are on
        // distinct levels. Keep the edge selected by the pathfinder.
        currentEdge = target.edge;
        const next = mix(position, target, step / d);
        orient(next.x - position.x, next.y - position.y, step);
        position = next;
      }
      budget -= step;
      if (d <= step + 0.00001) route.shift();
    }
    dirty = true;
    if (!route.length) stopAtDestination();
  }

  function markerAt(p, age) {
    const { x, y } = toScreen(p);
    const k = reducedMotion ? 0.5 : clamp(age / 0.55, 0, 1);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.45);
    ctx.strokeStyle = 'rgba(254,225,157,.9)';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.arc(0, 0, 5 + k * 4, 0, Math.PI * 2);
    ctx.stroke();
    if (k < 1) {
      ctx.strokeStyle = 'rgba(255,230,171,' + 0.6 * (1 - k) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, 9 + k * 16, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawPlayer() {
    const p = toScreen(position);
    const height = standingHeight(sceneId, position.y, 1000) * camera.scale;
    ctx.save();
    const origin = toScreen({ x: 0, y: 0 });
    ctx.translate(origin.x, origin.y);
    ctx.scale(camera.scale, camera.scale);
    plate.clipActor(ctx, position.x, position.y, height / camera.scale, 1000);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.translate(p.x, p.y);
    const tending = sceneId === 'outside' && !walking && actionUntil > time;
    const row = tending ? 6 : dirY < 0 ? 2 : walking ? 1 : 0;
    const facingLeft = tending
      ? inspectedHerb[0] < position.x * 0.96
      : faceLeft;
    let frame;
    if (tending) {
      const elapsed = clamp(
        time - actionUntil + herbActionDuration,
        0,
        herbActionDuration,
      );
      frame = Math.min(5, Math.floor(elapsed * 4));
    } else if (walking) {
      frame = Math.floor(gait) % 8;
    } else {
      frame = row === 2 ? 1 : Math.floor(time * 2) % 4;
    }
    if (
      !drawActorSprite(
        ctx,
        actorAtlas,
        row,
        frame,
        height,
        facingLeft,
        sceneId,
        true,
        roofShade(sceneId, position.x, position.y, 1000),
      )
    ) {
      plainSprite(
        ctx,
        height,
        walking ? Math.sin(gait * 0.85) : 0,
        dirY < 0,
        facingLeft,
      );
    }
    ctx.restore();
  }
  function drawPicture() {
    const top = toScreen({ x: 0, y: 0 });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(
      plate.bitmap,
      top.x,
      top.y,
      1000 * camera.scale,
      1000 * plate.aspect * camera.scale,
    );
    if (sceneId === 'outside')
      outsidePainting.draw(
        ctx,
        top,
        camera.scale,
        screenW,
        screenH,
        pixelRatio,
      );
  }
  function draw() {
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.fillStyle = '#35464a';
    ctx.fillRect(0, 0, screenW, screenH);
    if (!ready) return;
    drawPicture();
    const origin = toScreen({ x: 0, y: 0 });
    const detailAt = sceneId === 'outside' ? outsidePainting.sample : null;
    const waterVisible =
      !reducedMotion &&
      drawSceneWater(
        ctx,
        sceneId,
        plate.bitmap,
        origin,
        camera.scale,
        screenW,
        screenH,
        time,
        detailAt,
      );
    const reach = clamp(1 - (actionUntil - time) / herbActionDuration, 0, 1);
    const herbStroke = actionUntil > time ? Math.sin(Math.PI * reach) ** 2 : 0;
    const lifeBehind = drawLife(
      ctx,
      sceneId,
      origin,
      camera.scale,
      screenW,
      screenH,
      time,
      reducedMotion,
      position.y,
      false,
      plate.clipActor,
      herbStroke,
      plate.bitmap,
      detailAt,
    );
    if (marker && (walking || time - marker.start < 1.25))
      markerAt(marker.point, time - marker.start);
    drawPlayer();
    const lifeInFront = drawLife(
      ctx,
      sceneId,
      origin,
      camera.scale,
      screenW,
      screenH,
      time,
      reducedMotion,
      position.y,
      true,
      plate.clipActor,
      herbStroke,
      plate.bitmap,
      detailAt,
    );
    ambientMotionVisible = waterVisible || lifeBehind || lifeInFront;
    if (transition > 0) {
      ctx.fillStyle = 'rgba(22,26,24,' + (transition / 0.24) * 0.45 + ')';
      ctx.fillRect(0, 0, screenW, screenH);
    }
  }
  function tick(now) {
    if (stopped) return;
    if (suspended) {
      lastFrame = 0;
      frameId = requestAnimationFrame(tick);
      return;
    }
    const dt = lastFrame ? clamp((now - lastFrame) / 1000, 0, 0.065) : 0;
    lastFrame = now;
    time += dt;
    let cameraMoving = false;
    if (ready) {
      // Cap keyboard displacement at one small footstep per test, including
      // when a tab wakes or skips a frame.
      const splits = Math.max(1, Math.ceil(dt / 0.016));
      for (let i = 0; i < splits; i++) advance(dt / splits);
      nearPlaces();
      cameraMoving = updateCamera(dt);
      if (cameraMoving) dirty = true;
      transition = Math.max(0, transition - dt);
    }
    // Keep the standing animation alive without repainting the entire scene
    // at display refresh rate while nothing on the map is moving.
    if (
      dirty ||
      walking ||
      cameraMoving ||
      transition > 0 ||
      (marker && time - marker.start < 1.3) ||
      time - lastPaint >=
        (ambientMotionVisible && !reducedMotion ? 1 / 24 : 0.16)
    ) {
      draw();
      lastPaint = time;
    }
    publish();
    frameId = requestAnimationFrame(tick);
  }
  function pointFor(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function selectedPin(point) {
    if (!mapMode || !ready) return null;
    let best = null,
      gap = 14;
    for (const place of currentEdge.component.places) {
      if (place.pin === false) continue;
      const node = plate.graph.nodes.get(place.node);
      if (!node) continue;
      const s = toScreen(node);
      const d = Math.hypot(s.x - point.x, s.y - 5 - point.y);
      if (d < gap) {
        best = place;
        gap = d;
      }
    }
    return best;
  }
  function walkOnPlate(point) {
    if (!ready) return;
    const pin = selectedPin(point);
    if (pin) {
      go(pin.id);
      return;
    }
    const world = toWorld(point);
    const direct = nearestProjection(
      world,
      localSurfaces(position, currentEdge),
    );
    // Where two floors overlap in the painting, a tap along the player's own
    // bridge should retain its height.
    const hit =
      direct.outside <= 0.001
        ? direct
        : nearestProjection(world, currentEdge.component.surfaces);
    if (!hit || hit.outside > Math.min(1.25, 2 / camera.scale)) {
      notice('点石路、台阶或桥面可行走');
      return;
    }
    walkTo(hit);
  }
  canvas.style.touchAction = 'none';
  if (!canvas.hasAttribute('tabindex')) canvas.tabIndex = 0;
  listen(canvas, 'pointerdown', (e) => {
    if (e.button !== 0 || suspended || !ready || switching) return;
    const point = pointFor(e);
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { point, start: point, moved: false });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      a.moved = true;
      b.moved = true;
      pinch = {
        gap: Math.max(5, distance(a.point, b.point)),
        zoom: zoomFactor,
      };
    }
  });
  listen(canvas, 'pointermove', (e) => {
    const point = pointFor(e),
      entry = pointers.get(e.pointerId);
    if (!entry) return;
    const previous = entry.point;
    entry.point = point;
    if (distance(entry.start, point) > 10) entry.moved = true;
    if (ready && pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const ratio = distance(a.point, b.point) / pinch.gap;
      if (mapMode && ratio > 1.06) mapMode = false;
      if (!mapMode) zoomFactor = clamp(pinch.zoom * ratio, 0.7, 2.5);
      dirty = true;
    } else if (
      ready &&
      entry.moved &&
      !mapMode &&
      !pinch &&
      pointers.size === 1
    ) {
      const from = panCenter || camera;
      panCenter = boundedCenter(
        from.x - (point.x - previous.x) / camera.scale,
        from.y - (point.y - previous.y) / camera.scale,
        camera.scale,
      );
      dirty = true;
    }
  });
  listen(canvas, 'pointerup', (e) => {
    const entry = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (entry && !entry.moved && !pinch) walkOnPlate(pointFor(e));
    if (pointers.size < 2) pinch = null;
  });
  listen(canvas, 'pointercancel', (e) => {
    pointers.delete(e.pointerId);
    pinch = null;
  });
  listen(
    canvas,
    'wheel',
    (e) => {
      e.preventDefault();
      if (e.deltaY) zoom(-Math.sign(e.deltaY) * 0.55);
    },
    { passive: false },
  );
  function keyFrom(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }
  function formControl(target) {
    return target?.closest?.(
      'input,textarea,select,[contenteditable=true],dialog[open],[role=dialog]',
    );
  }
  listen(window, 'keydown', (e) => {
    if (
      suspended ||
      !ready ||
      switching ||
      e.defaultPrevented ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      formControl(e.target) ||
      document.querySelector('dialog[open],[aria-modal=true]:not([hidden])')
    )
      return;
    const key = keyFrom(e);
    if (motionKeys.has(key)) {
      e.preventDefault();
      if (!held.has(key)) {
        resetTravel();
        followPlayer();
        held.add(key);
      }
    } else if (!e.repeat && key === 'e') {
      e.preventDefault();
      enter();
    }
  });
  listen(window, 'keyup', (e) => {
    held.delete(keyFrom(e));
  });
  function releaseControls() {
    held.clear();
    stick.x = stick.y = 0;
    pointers.clear();
    pinch = null;
    lastFrame = 0;
  }
  listen(window, 'blur', releaseControls);
  listen(document, 'visibilitychange', () => {
    if (document.hidden) releaseControls();
  });
  const sensor = new ResizeObserver(resize);
  sensor.observe(canvas);
  resize();
  frameId = requestAnimationFrame(tick);
  return {
    go,
    inspectHerbs,
    enter,
    overview,
    zoom,
    recenter,
    getState,
    steer,
    worldToScreen,
    screenToWorld,
    async open(id, node) {
      suspended = false;
      if (ready && !switching && id === sceneId && node == null) {
        resize();
        dirty = true;
        publish(true);
        return true;
      }
      return loadScene(id, node);
    },
    pause() {
      suspended = true;
      releaseControls();
      resetTravel();
    },
    resume() {
      suspended = false;
      resize();
      dirty = true;
      publish(true);
    },
    destroy() {
      stopped = true;
      cancelAnimationFrame(frameId);
      listeners.abort();
      sensor.disconnect();
      releaseControls();
    },
  };
}
