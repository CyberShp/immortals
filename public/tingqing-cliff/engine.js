// World distances use a plate width of 1,000 units and square world units.
// Authored y coordinates are normalized to the plate height.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a, b, t) => ({x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t});
const motionKeys = new Map([
  ['ArrowLeft', [-1, 0]], ['a', [-1, 0]], ['ArrowRight', [1, 0]], ['d', [1, 0]],
  ['ArrowUp', [0, -1]], ['w', [0, -1]], ['ArrowDown', [0, 1]], ['s', [0, 1]],
]);

function graphFor(scene, aspect) {
  const nodes = new Map(Object.entries(scene.nodes).map(([id, [x, y]]) => [id, {x, y: y * aspect}]));
  const links = new Map([...nodes.keys()].map(id => [id, []]));
  const edges = scene.edges.map(([a, b, width]) => {
    const start = nodes.get(a), end = nodes.get(b);
    if (!start || !end) throw new Error('场景道路的端点不存在：' + [a, b].join(' / '));
    const length = distance(start, end);
    if (!length) throw new Error('场景道路长度为零：' + [a, b].join(' / '));
    const edge = {a, b, start, end, length, radius: Math.max(0.3, (width || 14) / 2 - (scene.footRadius ?? 1.5))};
    links.get(a).push(edge);
    links.get(b).push(edge);
    return edge;
  });
  // The north cliff is reachable through the council hall. Group corridors
  // by connectivity so a doorway on another terrace cannot be used remotely.
  const components = new Map();
  for (const id of nodes.keys()) {
    if (components.has(id)) continue;
    const component = {edges:[], places:[], placeIds:[], region:'main'};
    const pending = [id];
    components.set(id, component);
    while (pending.length) {
      const current = pending.pop();
      for (const edge of links.get(current)) {
        if (!edge.component) {
          edge.component = component;
          component.edges.push(edge);
        }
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
  return {nodes, links, edges};
}

function project(point, edge) {
  const dx = edge.end.x - edge.start.x, dy = edge.end.y - edge.start.y;
  const t = clamp(((point.x - edge.start.x) * dx + (point.y - edge.start.y) * dy) / (edge.length * edge.length), 0, 1);
  const center = mix(edge.start, edge.end, t);
  const gap = distance(point, center);
  const allowed = gap > edge.radius ? mix(center, point, edge.radius / gap) : point;
  return {edge, center, allowed, gap, outside: Math.max(0, gap - edge.radius)};
}

function nearestProjection(point, edges) {
  let best;
  for (const edge of edges) {
    const hit = project(point, edge);
    if (!best || hit.outside < best.outside - 0.0001 ||
        (Math.abs(hit.outside - best.outside) < 0.0001 && hit.gap < best.gap)) best = hit;
  }
  return best;
}

// Source and destination sit on temporary positions along their respective
// edges. Include both ends in the search so turning round is always possible.
function findRoute(graph, source, target) {
  const waypoint = (p, edge) => ({x:p.x, y:p.y, edge});
  if (source.edge === target.edge) return [waypoint(target.allowed, target.edge)];
  const costs = new Map(), previous = new Map(), visited = new Set();
  for (const id of [source.edge.a, source.edge.b]) {
    costs.set(id, distance(source.center, graph.nodes.get(id)));
  }
  for (;;) {
    let current = null, cost = Infinity;
    for (const [id, candidate] of costs) {
      if (!visited.has(id) && candidate < cost) {cost = candidate; current = id;}
    }
    if (current === null) break;
    visited.add(current);
    for (const edge of graph.links.get(current)) {
      const next = edge.a === current ? edge.b : edge.a;
      const candidate = cost + edge.length;
      if (candidate < (costs.get(next) ?? Infinity)) {
        costs.set(next, candidate);
        previous.set(next, {id:current, edge});
      }
    }
  }
  let last = null, length = Infinity;
  for (const id of [target.edge.a, target.edge.b]) {
    const cost = (costs.get(id) ?? Infinity) + distance(graph.nodes.get(id), target.center);
    if (cost < length) {last = id; length = cost;}
  }
  if (last === null) return [];
  const points = [];
  for (let id = last; id !== undefined;) {
    const parent = previous.get(id);
    points.push(waypoint(graph.nodes.get(id), parent?.edge ?? source.edge));
    id = parent?.id;
  }
  return [waypoint(source.center, source.edge), ...points.reverse(),
    waypoint(target.center, target.edge), waypoint(target.allowed, target.edge)];
}

function makePlate(scene) {
  const bitmap = new Image();
  bitmap.decoding = 'async';
  let resolveReady;
  const ready = new Promise(resolve => {resolveReady = resolve;});
  const occluders = (scene.occluders || []).filter(item => item.points?.length >= 3).map(item => {
    const xs = item.points.map(p => p[0]), ys = item.points.map(p => p[1]);
    return {...item, left:Math.min(...xs), right:Math.max(...xs), top:Math.min(...ys), bottom:Math.max(...ys)};
  });
  const plate = {scene, bitmap, ready, graph: null, aspect: 1, loaded: false, occluders};
  bitmap.onload = () => {
    plate.aspect = bitmap.naturalHeight / bitmap.naturalWidth;
    try {
      plate.graph = graphFor(scene, plate.aspect);
      plate.loaded = Boolean(plate.graph.links.get(scene.spawn)?.length);
    } catch (error) {
      console.error(error);
    }
    resolveReady(plate.loaded);
  };
  bitmap.onerror = () => resolveReady(false);
  bitmap.src = scene.image;
  return plate;
}

function plainSprite(ctx, size, stride, back, flip) {
  ctx.save();
  ctx.scale((flip ? -1 : 1) * size / 30, size / 30);
  const path = (points, color) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath(); ctx.fill();
  };
  ctx.fillStyle = '#312d29';
  ctx.fillRect(-4, -4, 3, 3 + stride); ctx.fillRect(1, -4, 3, 3 - stride);
  path([-3,-21,3,-21,5,-16,6,-10,4,-11,5,-3,-5,-3,-4,-11,-6,-10,-5,-16],'#233b3d');
  path([-2,-20,0,-19,3,-21,3,-15,1,-13,3,-4,-3,-4,-2,-15,-4,-16], '#a4ada0');
  path([-3,-21,2,-19,-1,-15,-3,-15], '#d8d2b9');
  ctx.fillStyle = '#805c3e'; ctx.fillRect(-3,-14,6,2);
  ctx.fillStyle = '#332b26'; ctx.fillRect(-3.5,-27,6.5,7);
  if (!back) {ctx.fillStyle = '#d2aa86'; ctx.fillRect(-2,-25,4.6,4.5);}
  ctx.fillStyle = '#292b27'; ctx.fillRect(-3,-29,5,3);
  ctx.fillStyle = '#ceae65'; ctx.fillRect(-4,-28,6,0.9);
  ctx.restore();
}

export function startGame(canvas, scenes, {onUpdate = () => {}, onNotice = () => {}} = {}) {
  const ctx = canvas.getContext('2d');
  const plates = Object.fromEntries(Object.entries(scenes).map(([id, info]) => [id, makePlate(info)]));
  const traveler = new Image();
  traveler.src = new URL('assets/traveler.webp', import.meta.url).href;
  const listeners = new AbortController();
  const listen = (target, type, fn, options) => target.addEventListener(type, fn, {...options, signal:listeners.signal});
  const held = new Set(), pointers = new Map();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let sceneId = 'outside', plate = plates.outside, position = {x:0,y:0}, currentEdge = null, route = [];
  let screenW = 0, screenH = 0, pixelRatio = 1;
  let camera = {x:500, y:350, scale:1}, zoomFactor = 1, mapMode = false;
  let nearest = null, near = null, destination = null, walking = false;
  let dirY = -1, faceLeft = false, gait = 0, marker = null, hover = null;
  let time = 0, transition = 0, lastMessage = '', lastMessageAt = -10;
  let frameId = 0, lastFrame = 0, lastSent = -10, lastPaint = -10, dirty = true, ready = false, stopped = false;
  let sceneSwitch = 0, switching = false, outdoorDoorway = null, pinch = null;

  function getState() {
    return {
      sceneId, title:plate?.scene.title ?? '', sceneTitle:plate?.scene.title ?? '',
      nearestId:nearest?.id ?? null, nearestPlace:nearest, nearPlace:near,
      walking, overview:mapMode, destination, destinationId:destination, ready,
      zoom:zoomFactor, position:[position.x, position.y / (plate?.aspect || 1)],
      region:currentEdge?.component.region ?? 'main',
      reachablePlaceIds:currentEdge?.component.placeIds ?? [],
    };
  }
  function publish(force = false) {
    if (!force && (!dirty || time - lastSent < 0.12)) return;
    lastSent = time; dirty = false;
    onUpdate(getState());
  }
  function notice(text) {
    if (text && (text !== lastMessage || time - lastMessageAt > 1.8)) {
      lastMessage = text; lastMessageAt = time; onNotice(text);
    }
  }
  function nearPlaces() {
    if (!ready) {nearest = null; near = null; return;}
    let best = null, bestDistance = Infinity, door = null, doorDistance = Infinity;
    for (const place of currentEdge.component.places) {
      const node = plate.graph.nodes.get(place.node);
      if (!node) continue;
      const d = distance(position, node);
      if (d < bestDistance) {best = place; bestDistance = d;}
      if (place.enter && d < doorDistance && d <= (place.range ?? plate.scene.interactRadius ?? (sceneId === 'outside' ? 11 : 17))) {
        door = place; doorDistance = d;
      }
    }
    const candidate = door ?? (bestDistance <= (best?.range ?? plate.scene.interactRadius ?? 14) ? best : null);
    if (nearest !== best || near !== candidate) dirty = true;
    nearest = best; near = candidate;
  }
  function cameraGoal() {
    const height = plate.aspect * 1000;
    const fit = Math.min(screenW / 1000, screenH / height);
    if (mapMode) return {x:500, y:height/2, scale:fit};
    const cover = Math.max(screenW / 1000, screenH / height);
    const baseline = plate.scene.zoom ?? (sceneId === 'outside' ? (screenW > screenH ? 1.6 : 1.27) : 1.03);
    const scale = Math.max(cover, cover * baseline * zoomFactor);
    const halfW = screenW / (2 * scale), halfH = screenH / (2 * scale);
    return {x: clamp(position.x, halfW, Math.max(halfW, 1000 - halfW)),
      y:clamp(position.y - halfH * .1, halfH, Math.max(halfH, height - halfH)), scale};
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    screenW = Math.max(1,rect.width); screenH = Math.max(1,rect.height);
    pixelRatio = Math.max(1,Math.min(window.devicePixelRatio || 1, 2));
    const w = Math.round(screenW * pixelRatio), h = Math.round(screenH * pixelRatio);
    if (canvas.width !== w || canvas.height !== h) {canvas.width = w; canvas.height = h;}
    if (ready) camera = cameraGoal();
    dirty = true;
  }
  function toScreen(p) {
    return {x:(p.x - camera.x) * camera.scale + screenW / 2, y:(p.y - camera.y) * camera.scale + screenH / 2};
  }
  function toWorld(p) {
    return {x:(p.x-screenW/2)/camera.scale+camera.x, y:(p.y-screenH/2)/camera.scale+camera.y};
  }
  function resetTravel() {
    route = []; walking = false; destination = null; marker = null; dirty = true;
  }
  async function loadScene(nextId, nodeId) {
    const nextPlate = plates[nextId];
    if (!nextPlate) {notice('这里暂时无法进入'); return false;}
    const token = ++sceneSwitch;
    switching = true;
    held.clear(); resetTravel();
    const loaded = await nextPlate.ready;
    if (token !== sceneSwitch || stopped) return false;
    switching = false;
    if (!loaded) {
      notice('场景未能载入，请刷新后重试');
      return false;
    }
    plate = nextPlate; sceneId = nextId;
    const spawnId = plate.graph.nodes.has(nodeId) ? nodeId : plate.scene.spawn;
    position = {...plate.graph.nodes.get(spawnId)};
    currentEdge = plate.graph.links.get(spawnId)[0];
    ready = true; zoomFactor = 1; mapMode = false; hover = null; pinch = null; pointers.clear();
    transition = reducedMotion ? 0 : 0.24;
    nearPlaces(); resize(); camera = cameraGoal(); dirty = true; publish(true);
    return true;
  }
  function stopAtDestination() {
    route = []; walking = false; destination = null; dirty = true;
    nearPlaces();
  }
  function walkTo(target, id = null) {
    if (!ready || switching || !target) return false;
    const source = project(position, currentEdge);
    const path = findRoute(plate.graph, source, target);
    if (!path.length) {notice('此处没有相通的山路'); return false;}
    held.clear();
    route = [];
    let last = position;
    for (const point of path) {
      if (distance(last, point) > .04) {route.push(point); last = point;}
    }
    destination = route.length ? id : null; walking = Boolean(route.length);
    marker = {point:target.allowed, start:time};
    if (!walking) nearPlaces();
    dirty = true; publish(true);
    return true;
  }
  function go(id) {
    if (!ready) return false;
    const place = (plate.scene.places || []).find(p => p.id === id);
    const node = plate.graph.nodes.get(place?.node ?? id);
    if (!node) return false;
    const edge = plate.graph.links.get(place?.node ?? id)?.[0];
    if (!edge) return false;
    return walkTo(project(node, edge), place?.id ?? id);
  }
  function enter() {
    if (!ready || switching || walking || !near?.enter) return false;
    const through = near;
    if (sceneId === 'outside') outdoorDoorway = through.node;
    const nextNode = through.enter === 'outside'
      ? (through.returnNode ?? outdoorDoorway)
      : through.arrivalNode;
    loadScene(through.enter, nextNode);
    return true;
  }
  function overview() {
    if (!ready) return false;
    mapMode = !mapMode; hover = null; dirty = true; publish(true);
    return mapMode;
  }
  function zoom(delta) {
    if (!ready || !Number.isFinite(delta) || !delta) return;
    if (mapMode && delta < 0) return;
    if (mapMode) {mapMode = false; zoomFactor = .85;}
    const next = clamp(zoomFactor * Math.pow(1.22, delta), .65, 2.5);
    if (zoomFactor === next && delta < 0) {mapMode = true;}
    zoomFactor = next; dirty = true; publish(true);
  }
  function recenter() {
    if (!ready) return;
    zoomFactor = 1; mapMode = false; camera = cameraGoal(); dirty = true; publish(true);
  }
  function orient(dx,dy,moved) {
    if (Math.abs(dy) > moved * .16) dirY = Math.sign(dy);
    if (Math.abs(dx) > moved * .16) faceLeft = dx < 0;
    gait += moved / (sceneId === 'outside' ? 2.4 : 5);
  }
  function advance(dt) {
    let x = 0, y = 0;
    for (const key of held) {const v = motionKeys.get(key); x += v[0]; y += v[1];}
    const speed = plate.scene.speed ?? (sceneId === 'outside' ? 64 : 103);
    if (x || y) {
      if (route.length || destination) resetTravel();
      const norm = Math.hypot(x,y), step = dt * speed;
      const wish = {x:position.x+x / norm*step, y:position.y+y / norm*step};
      // Only adjoining corridors can be entered with free movement. Apparent
      // crossings on the flat plate can represent different terrace heights.
      const candidates = new Set([currentEdge]);
      for (const id of [currentEdge.a, currentEdge.b]) {
        for (const next of plate.graph.links.get(id)) {
          if (distance(position, plate.graph.nodes.get(id)) <= Math.max(currentEdge.radius,next.radius) + step + .1)
            candidates.add(next);
        }
      }
      const hit = nearestProjection(wish, candidates);
      const moved = distance(position,hit.allowed);
      if (moved > .015) {
        orient(hit.allowed.x-position.x,hit.allowed.y-position.y,moved);
        position = {...hit.allowed}; currentEdge = hit.edge;
      }
      walking = moved > .015; dirty = true;
      return;
    }
    if (!route.length) {
      if (walking) {walking = false; dirty = true;}
      return;
    }
    let budget = speed * dt;
    while (route.length && budget > 0) {
      const target = route[0], d = distance(position,target), step = Math.min(d, budget);
      if (d > .0001) {
        // Overlapping bridges and lower paths may share pixels but are on
        // distinct levels. Keep the edge selected by the pathfinder.
        currentEdge = target.edge;
        const next = mix(position,target,step / d);
        orient(next.x-position.x,next.y-position.y,step); position = next;
      }
      budget -= step;
      if (d <= step + .00001) route.shift();
    }
    dirty = true;
    if (!route.length) stopAtDestination();
  }

  function markerAt(p, age) {
    const {x,y} = toScreen(p);
    const k = reducedMotion ? .5 : clamp(age/.55, 0, 1);
    ctx.save(); ctx.translate(x, y); ctx.scale(1,.45);
    ctx.strokeStyle = 'rgba(254,225,157,.9)'; ctx.lineWidth = 1.35;
    ctx.beginPath(); ctx.arc(0,0,5 + k * 4,0,Math.PI*2); ctx.stroke();
    if (k < 1) {
      ctx.strokeStyle = 'rgba(255,230,171,' + (.6*(1-k)) + ')';
      ctx.beginPath(); ctx.arc(0,0,9+k*16,0,Math.PI*2); ctx.stroke();
    }
    ctx.restore();
  }
  function drawPlayer() {
    const p = toScreen(position), depth = position.y/(1000*plate.aspect);
    const heightWorld = (plate.scene.actorHeight ?? (sceneId === 'outside' ? 19 : 68)) * (.91+.14*depth);
    const height = Math.max(mapMode ? 7 : 11, heightWorld*camera.scale);
    ctx.save(); ctx.translate(p.x,p.y);
    const shade = ctx.createRadialGradient(0,0,0,0,0,height*.26);
    shade.addColorStop(0,'rgba(24,19,14,.65)'); shade.addColorStop(.65,'rgba(24,19,14,.31)');
    shade.addColorStop(1,'rgba(24,19,14,0)');
    ctx.save(); ctx.scale(1,.33); ctx.fillStyle = shade;
    ctx.fillRect(-height*.26,-height*.26,height*.52,height*.52); ctx.restore();
    if (traveler.complete && traveler.naturalWidth) {
      const sourceSize = traveler.naturalWidth/8;
      const row = (walking ? 0 : 2)+(dirY < 0 ? 1 : 0);
      const frame = walking ? Math.floor(gait)%8 : Math.floor(time*3)%4;
      const spriteSize = height*64/48;
      if (faceLeft) ctx.scale(-1,1);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(traveler,frame*sourceSize,row*sourceSize,sourceSize,sourceSize,
        -spriteSize*.5,-spriteSize*58/64,spriteSize,spriteSize);
    } else {
      plainSprite(ctx,height,walking ? Math.sin(gait*.85) : 0,dirY<0,faceLeft);
    }
    ctx.restore();
    return height;
  }
  function drawPlayerPin(height) {
    if (mapMode) {
      const p = toScreen(position);
      ctx.save(); ctx.translate(p.x,p.y-height-1);
      ctx.shadowColor = '#201a16'; ctx.shadowBlur = 3; ctx.fillStyle = '#fbdd89';
      ctx.beginPath(); ctx.moveTo(-3,-4); ctx.lineTo(3,-4); ctx.lineTo(0,0); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  function drawPicture() {
    const top = toScreen({x:0,y:0});
    ctx.drawImage(plate.bitmap,top.x,top.y,1000*camera.scale,1000*plate.aspect*camera.scale);
  }
  function drawFront(height) {
    const spriteH = height * 1.34 / camera.scale;
    const feetY = position.y / plate.aspect;
    for (const item of plate.occluders) {
      if (feetY >= item.frontY || position.x + spriteH / 2 < item.left ||
          position.x - spriteH / 2 > item.right || feetY + spriteH * .1 / plate.aspect < item.top ||
          feetY - spriteH / plate.aspect > item.bottom) continue;
      ctx.save(); ctx.beginPath();
      for (const [i,[x,y]] of item.points.entries()) {
        const p = toScreen({x,y:y*plate.aspect});
        if (i) ctx.lineTo(p.x,p.y); else ctx.moveTo(p.x,p.y);
      }
      ctx.closePath(); ctx.clip(); drawPicture(); ctx.restore();
    }
  }
  function drawMap() {
    if (!mapMode) return;
    ctx.save();
    if (route.length) {
      ctx.setLineDash([3,5]); ctx.strokeStyle = 'rgba(237,211,146,.85)'; ctx.lineWidth = 1.35; ctx.beginPath();
      for (const [i,pt] of [position,...route].entries()) {
        const p = toScreen(pt); if (!i) ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y);
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
    for (const place of currentEdge.component.places) {
      if (place.pin === false) continue;
      const node = plate.graph.nodes.get(place.node);
      if (!node) continue;
      const p = toScreen(node);
      ctx.save(); ctx.translate(p.x,p.y);
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(-3.8,-5); ctx.lineTo(0,-10); ctx.lineTo(3.8,-5); ctx.closePath();
      ctx.fillStyle = place.id === destination ? '#e6bd66' : 'rgba(36,43,34,.91)';
      ctx.strokeStyle = '#e6cc8f'; ctx.lineWidth = 1.15; ctx.fill(); ctx.stroke(); ctx.restore();
      if (hover === place.id && !pointers.size) {
        ctx.font = '500 13px system-ui, sans-serif'; ctx.textAlign = 'center';
        const width = ctx.measureText(place.title).width + 18;
        const cx = clamp(p.x,width/2+3,screenW-width/2-3);
        ctx.fillStyle = 'rgba(26,28,23,.92)'; ctx.fillRect(cx-width/2,p.y-32,width,20);
        ctx.fillStyle = '#f7e7ba'; ctx.fillText(place.title,cx,p.y-17);
      }
    }
    ctx.restore();
  }
  function draw() {
    ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
    ctx.fillStyle = '#151b19'; ctx.fillRect(0,0,screenW,screenH);
    if (!ready) return;
    drawPicture();
    if (marker && (walking || time-marker.start < 1.25)) markerAt(marker.point,time-marker.start);
    const height = drawPlayer();
    drawFront(height); drawMap(); drawPlayerPin(height);
    if (transition > 0) {
      ctx.fillStyle = 'rgba(22,26,24,'+(transition/.24*.45)+')';
      ctx.fillRect(0,0,screenW,screenH);
    }
  }
  function tick(now) {
    if (stopped) return;
    const dt = lastFrame ? clamp((now-lastFrame)/1000,0,.065) : 0;
    lastFrame = now; time += dt;
    let cameraMoving = false;
    if (ready) {
      // Cap keyboard displacement at one small footstep per test, including
      // when a tab wakes or skips a frame.
      const splits = Math.max(1, Math.ceil(dt/.016));
      for (let i = 0; i < splits; i++) advance(dt/splits);
      nearPlaces();
      const goal = cameraGoal(), smooth = reducedMotion ? 1 : 1 - Math.exp(-10*dt);
      cameraMoving = Math.abs(goal.x-camera.x) * camera.scale > .15 ||
        Math.abs(goal.y-camera.y) * camera.scale > .15 || Math.abs(goal.scale-camera.scale) * 1000 > .15;
      camera.x += (goal.x-camera.x)*smooth; camera.y += (goal.y-camera.y)*smooth;
      camera.scale += (goal.scale-camera.scale)*smooth;
      transition = Math.max(0,transition-dt);
    }
    // Keep the standing animation alive without repainting the entire scene
    // at display refresh rate while nothing on the map is moving.
    if (dirty || walking || cameraMoving || transition > 0 || (marker && time-marker.start < 1.3) || time-lastPaint >= .16) {
      draw(); lastPaint = time;
    }
    publish(); frameId = requestAnimationFrame(tick);
  }
  function pointFor(e) {
    const rect = canvas.getBoundingClientRect();
    return {x:e.clientX-rect.left, y:e.clientY-rect.top};
  }
  function selectedPin(point) {
    if (!mapMode || !ready) return null;
    let best = null, gap = 14;
    for (const place of currentEdge.component.places) {
      if (place.pin === false) continue;
      const node = plate.graph.nodes.get(place.node);
      if (!node) continue;
      const s = toScreen(node);
      const d = Math.hypot(s.x-point.x,s.y-5-point.y);
      if (d < gap) {best=place;gap=d;}
    }
    return best;
  }
  function walkOnPlate(point) {
    if (!ready) return;
    const pin = selectedPin(point);
    if (pin) {go(pin.id);return;}
    const world = toWorld(point), hit = nearestProjection(world,currentEdge.component.edges);
    if (!hit || hit.outside > Math.min(8, 8/camera.scale)) {
      notice('点石路、台阶或桥面可行走'); return;
    }
    walkTo(hit);
  }
  canvas.style.touchAction = 'none';
  if (!canvas.hasAttribute('tabindex')) canvas.tabIndex = 0;
  listen(canvas,'pointerdown',e => {
    if (e.button !== 0) return;
    const point = pointFor(e);
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId,{point,start:point,moved:false});
    if (pointers.size === 2) {
      const [a,b] = [...pointers.values()];
      a.moved = true; b.moved = true;
      pinch = {gap:Math.max(5,distance(a.point,b.point)),zoom:zoomFactor};
    }
  });
  listen(canvas,'pointermove',e => {
    const point = pointFor(e), entry = pointers.get(e.pointerId);
    if (!entry) {hover = selectedPin(point)?.id ?? null;return;}
    entry.point = point;
    if (distance(entry.start,point) > 10) entry.moved = true;
    if (ready && pinch && pointers.size === 2) {
      const [a,b] = [...pointers.values()];
      const ratio = distance(a.point,b.point)/pinch.gap;
      if (mapMode && ratio > 1.06) mapMode = false;
      if (!mapMode) zoomFactor = clamp(pinch.zoom*ratio,.65,2.5);
      dirty = true;
    }
  });
  listen(canvas,'pointerup',e => {
    const entry = pointers.get(e.pointerId); pointers.delete(e.pointerId);
    if (entry && !entry.moved && !pinch) walkOnPlate(pointFor(e));
    if (pointers.size < 2) pinch = null;
  });
  listen(canvas,'pointercancel',e => {pointers.delete(e.pointerId);pinch = null;});
  listen(canvas,'pointerleave',() => {hover=null;});
  listen(canvas,'wheel',e => {
    e.preventDefault(); if (e.deltaY) zoom(-Math.sign(e.deltaY)*.55);
  }, {passive:false});
  function keyFrom(e) {return e.key.length === 1 ? e.key.toLowerCase() : e.key;}
  function formControl(target) {
    return target?.closest?.('input,textarea,select,[contenteditable=true],dialog[open],[role=dialog]');
  }
  listen(window,'keydown',e => {
    if (!ready || switching || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || formControl(e.target) ||
        document.querySelector('dialog[open],[aria-modal=true]:not([hidden])')) return;
    const key = keyFrom(e);
    if (motionKeys.has(key)) {
      e.preventDefault();
      if (!held.has(key)) {resetTravel();held.add(key);}
    } else if (!e.repeat && key === 'e') {
      e.preventDefault(); enter();
    }
  });
  listen(window,'keyup',e => {held.delete(keyFrom(e));});
  function releaseControls() {held.clear();pointers.clear();pinch=null;lastFrame=0;}
  listen(window,'blur',releaseControls);
  listen(document,'visibilitychange',() => {if (document.hidden) releaseControls();});
  const sensor = new ResizeObserver(resize); sensor.observe(canvas); resize();
  loadScene('outside'); frameId = requestAnimationFrame(tick);
  return {go,enter,overview,zoom,recenter,getState,
    destroy() {stopped=true;cancelAnimationFrame(frameId);listeners.abort();sensor.disconnect();releaseControls();}};
}
