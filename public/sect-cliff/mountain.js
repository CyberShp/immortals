// Exterior and spring paths use painting pixels. Hall and dorm paths already
// use the 0…1000 coordinates expected by the movement engine.
export function sceneAsset(path) {
  const url = new URL(path, import.meta.url);
  url.search = new URL(import.meta.url).search;
  return url.href;
}

const sceneIds = ['outside', 'hall', 'dorm', 'spring'];
export const artwork = Object.fromEntries(
  sceneIds.map((id) => [id, sceneAsset('./assets/' + id + '.webp')]),
);

// Match the fixed map export, which rounds exact half values to even.
function precision(value, digits) {
  const factor = 10 ** digits,
    scaled = value * factor,
    lower = Math.floor(scaled);
  if (scaled - lower === 0.5 && lower % 2 === 0) return lower / factor;
  return +value.toFixed(digits);
}

// A court is surveyed at foot level. Slice its outline and the footprints of
// furniture into convex bands so keyboard collision and click routing use the
// same open floor all the way around each object.
function courtPatches({ floor, solids = [] }) {
  const edges = [floor, ...solids].flatMap((ring, ringId) =>
    ring.flatMap(([x, y], index) => {
      const [nextX, nextY] = ring[(index + 1) % ring.length];
      if (nextY === y) return [];
      return [
        {
          x,
          y,
          ringId,
          minY: Math.min(y, nextY),
          maxY: Math.max(y, nextY),
          slope: (nextX - x) / (nextY - y),
        },
      ];
    }),
  );
  const xAt = (edge, y) => edge.x + edge.slope * (y - edge.y);
  const levels = new Set(edges.flatMap((edge) => [edge.minY, edge.maxY]));
  // A table can touch a wall or project past it. Edge order changes where
  // outlines cross, so split there and subtract only from inside the court.
  for (let i = 0; i < edges.length; i++) {
    const a = edges[i];
    for (let j = 0; j < i; j++) {
      const b = edges[j];
      if (a.ringId === b.ringId || a.slope === b.slope) continue;
      const lo = Math.max(a.minY, b.minY),
        hi = Math.min(a.maxY, b.maxY);
      if (lo >= hi) continue;
      const y = lo + (xAt(b, lo) - xAt(a, lo)) / (a.slope - b.slope);
      if (y > lo + 1e-7 && y < hi - 1e-7) levels.add(y);
    }
  }
  const slices = [...levels].sort((a, b) => a - b);
  const patches = [];
  for (let i = 1; i < slices.length; i++) {
    const low = slices[i - 1],
      high = slices[i],
      mid = (low + high) / 2;
    const cuts = edges
      .filter((edge) => edge.minY < mid && mid < edge.maxY)
      .sort((a, b) => xAt(a, mid) - xAt(b, mid));
    const inside = new Set();
    for (let j = 0; j < cuts.length - 1; j++) {
      const left = cuts[j],
        right = cuts[j + 1];
      if (!inside.delete(left.ringId)) inside.add(left.ringId);
      if (inside.size !== 1 || !inside.has(0)) continue;
      const band = [
        [xAt(left, low), low],
        [xAt(right, low), low],
      ];
      if (Math.abs(band[1][0] - band[0][0]) < 1e-7) band.pop();
      const topRight = xAt(right, high),
        topLeft = xAt(left, high);
      band.push([topRight, high]);
      if (Math.abs(topLeft - topRight) > 1e-7) band.push([topLeft, high]);
      if (band.length > 2) patches.push(band);
    }
  }
  return patches;
}

function compilePainting(source, outside) {
  const [width, height] = source.size;
  const normalize = ([x, y]) => [
    precision((x * 1000) / width, 4),
    precision((y * 1000) / height, 4),
  ];
  const nodes = {},
    ids = new Map();
  function nodeId(point) {
    const foot = typeof point === 'string' ? source.points[point] : point;
    const key = foot.join(',');
    if (!ids.has(key)) {
      const id = String(ids.size);
      ids.set(key, id);
      nodes[id] = normalize(foot);
    }
    return ids.get(key);
  }
  const edges = [];
  const uphillEdges = [];
  for (const [breadth, ...line] of source.paths) {
    const road = line.map(nodeId);
    for (let i = 1; i < road.length; i++) {
      if (road[i - 1] === road[i]) continue;
      if (source.uphillPaths?.includes(line[0])) uphillEdges.push(edges.length);
      edges.push([
        road[i - 1],
        road[i],
        precision((breadth * 1000) / width, 3),
      ]);
    }
  }
  const places = source.spots.map(({ point, ...place }) => ({
    pin: false,
    ...place,
    node: nodeId(point),
  }));
  return {
    title: source.title,
    nodes,
    edges,
    uphillEdges,
    places,
    spawn: nodeId(source.spawn),
    speed: source.speed,
    footRadius: source.footRadius ?? (outside ? 0.85 : 1.7),
    interactRadius: source.interactRadius ?? (outside ? 7 : 15),
    patches: [
      ...source.patches,
      ...Object.values(source.courts ?? {}).flatMap(courtPatches),
    ].map((floor) => floor.map(normalize)),
    occluders: source.front.map(([depth, polygon, openings]) => ({
      ...(Array.isArray(depth)
        ? { depth: depth.map(normalize) }
        : { frontY: precision((depth * 1000) / height, 4) }),
      points: polygon.map(normalize),
      openings: openings?.map((opening) => opening.map(normalize)),
    })),
  };
}

export function compileMountain(sources) {
  const scenes = Object.fromEntries(
    sceneIds.map((id) => {
      const outside = id === 'outside';
      const map = sources[id].nodes
        ? sources[id]
        : compilePainting(sources[id], outside);
      return [id, { ...map, id, kind: outside ? 'outdoor' : 'indoor' }];
    }),
  );
  for (const door of scenes.outside.places.filter((p) => p.enter)) {
    const inside = scenes[door.enter].places.find(
      (p) => p.id === door.destinationKey,
    );
    if (
      !inside ||
      inside.enter !== 'outside' ||
      inside.arrivalPlace !== door.id
    ) {
      throw new Error('室内外门口不对应：' + door.title);
    }
    door.arrivalNode = inside.node;
    door.arrivalPlace = inside.id;
    inside.arrivalNode = door.node;
  }
  return scenes;
}

export async function loadMountain() {
  const entries = await Promise.all(
    sceneIds.map(async (id) => {
      const response = await fetch(sceneAsset('./map/' + id + '.json'));
      if (!response.ok) throw new Error('无法载入山图：' + id);
      return [id, await response.json()];
    }),
  );
  return compileMountain(Object.fromEntries(entries));
}
