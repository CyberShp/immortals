import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// Usage: node scripts/batch5-grounding-browser.mjs --baseUrl http://127.0.0.1:4197 --phase baseline --out /absolute/qa/path
// Static screenshots are explicit fixtures. Route observations use the real clock;
// natural smoke uses a fresh context and does not reset, freeze, place, or seek.
const options = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, args) => {
    if (arg.startsWith('--')) pairs.push([arg.slice(2), args[i + 1]]);
    return pairs;
  }, []),
);
const baseUrl =
  options.baseUrl ?? options['base-url'] ?? 'http://127.0.0.1:4196';
const phase = options.phase ?? 'candidate';
const out =
  options.out ?? '/Volumes/Media/immortal-qa/batch5-grounding-20261104';
const comparePhase = options.comparePhase ?? 'baseline';
const shots = `${out}/shots/${phase}`;
await mkdir(shots, { recursive: true });
await mkdir(`${out}/evidence`, { recursive: true });
const report = {
  phase,
  baseUrl,
  startedAt: new Date().toISOString(),
  method: {
    browser:
      'headed system Chrome; playwright-core; DPR 2; 1600x1000; CSS zoom .95',
    static:
      'FIXTURE: fixed performance/RAF/Date.now; reset+freeze; __motionDebug.place uses actual nearestWalkable; no forced coordinates',
    routes:
      'DIRECTED FIXTURE: frozen simulation; __motionDebug.route uses actual findPath; normal real performance clock and speed; no seek/walkScale; short observations do not claim arrival',
    natural:
      'NATURAL SMOKE: fresh browser context; default simulation and real clock; no reset/freeze/advance/place/seek',
    scope:
      'v4 only; historical baseline compatibility evidence is retained separately.',
  },
  errors: [],
  httpErrors: [],
  failedRequests: [],
  checks: [],
  screenshots: [],
};
const check = (name, pass, detail) => {
  report.checks.push({ name, pass, detail });
  console.log(JSON.stringify({ name, pass, detail }).slice(0, 1300));
};
const browser = await chromium.launch({
  executablePath:
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: false,
  args: ['--enable-unsafe-swiftshader'],
});
const contexts = [];
async function open(world, label, fixed = false) {
  if (world !== 'v4') throw Error('This acceptance run only opens v4 scenes.');
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 2,
  });
  contexts.push(context);
  if (fixed)
    await context.addInitScript(() => {
      performance.now = () => 100000;
      Date.now = () => 1793808000000;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => raf(() => cb(100000));
    });
  const page = await context.newPage();
  const resources = [];
  page.on('request', (request) => resources.push(request.url()));
  page.on('pageerror', (error) =>
    report.errors.push({ label, message: error.message }),
  );
  page.on('response', (response) => {
    if (response.status() >= 400)
      report.httpErrors.push({
        label,
        status: response.status(),
        url: response.url(),
      });
  });
  page.on('requestfailed', (request) =>
    report.failedRequests.push({
      label,
      url: request.url(),
      error: request.failure(),
    }),
  );
  await page.goto(`${baseUrl}/?world=${world}&debug=1`, {
    waitUntil: 'domcontentloaded',
    timeout: 45000,
  });
  await page.waitForFunction(
    (world) =>
      window.__mapReady &&
      window.__xianfu &&
      (world !== 'v4' || window.__worldV4),
    world,
    { timeout: 45000 },
  );
  await page.evaluate(() => {
    document.documentElement.style.zoom = '.95';
  });
  return { context, page, resources };
}
async function freeze(page) {
  await page.evaluate(() => {
    window.__xianfu.reset();
    window.__xianfu.freeze(true);
    window.__ui?.closeAll();
  });
}
const measuredFrames = new Map();
async function measureFrame(page, file) {
  if (measuredFrames.has(file)) return measuredFrames.get(file);
  const response = await page.request.get(`${baseUrl}/assets/${file}`);
  if (!response.ok())
    throw Error(`Frame measurement HTTP ${response.status()}: ${file}`);
  const { data, info } = await sharp(await response.body())
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let top = info.height,
    bottom = -1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (data[(y * info.width + x) * 4 + 3] > 128) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
  const result = {
    file,
    width: info.width,
    height: info.height,
    alphaThreshold: 128,
    top,
    bottom,
  };
  measuredFrames.set(file, result);
  return result;
}
async function sample(page) {
  return page.evaluate(() => ({
    wall: Date.now(),
    perf: performance.now(),
    tick: window.__xianfu.world().tick,
    camera: window.__camera.get(),
    actors: window.__mapStats.disciples,
    fallbacks: window.__mapStats.fallbacks,
    raisedForVisibility: window.__mapStats.raisedForVisibility,
    textures: window.__worldV4?.textureStatus(),
    motions: window.__worldV4?.motionState(),
    grounding: window.__worldV4?.groundingStats?.() ?? null,
  }));
}
async function camera(page, center, zoom) {
  await page.evaluate(
    ({ center, zoom }) => {
      window.__camera.set({ x: center[0], y: center[1], zoom });
    },
    { center, zoom },
  );
  await page.waitForTimeout(120);
}
async function shot(page, name, kind, detail, canvasOnly = false) {
  if (!canvasOnly)
    await page.evaluate(
      ({ label, detail }) => {
        document.querySelector('#batch5-evidence-label')?.remove();
        const node = document.createElement('div');
        node.id = 'batch5-evidence-label';
        node.textContent = `${label} | ${detail}`;
        node.style.cssText =
          'position:fixed;left:12px;bottom:12px;z-index:99999;max-width:90vw;padding:7px 10px;background:#112a2eeb;color:#fff;font:13px monospace;pointer-events:none';
        document.body.append(node);
      },
      { label: `${phase} / ${kind}`, detail },
    );
  const path = `${shots}/${name}.png`;
  await (canvasOnly ? page.locator('canvas') : page).screenshot({ path });
  const state = await sample(page);
  report.screenshots.push({ name, path, kind, detail, state });
  return state;
}
async function brazierEvidence(page) {
  const file = 'world-v4/props/brazier-light.png';
  const runtime = await page.evaluate((file) => {
    const expectedPoint = window.__worldV4.uv(51.1, -5.9);
    return {
      layer: window.__worldV4.layers.find((l) => l.file === file),
      expectedPoint,
      centerWalkable: window.__world.walkable(...expectedPoint),
      textures: window.__worldV4.textureStatus(),
    };
  }, file);
  const assets = JSON.parse(
    await readFile(
      new URL('../src/render/world-v4-assets.json', import.meta.url),
      'utf8',
    ),
  );
  const asset = assets.find((a) => a.file === file);
  const response = await page.request.get(`${baseUrl}/assets/${file}`);
  if (!response.ok()) throw Error(`Brazier asset HTTP ${response.status()}`);
  const served = await response.body();
  const local = await readFile(
    new URL(`../public/assets/${file}`, import.meta.url),
  );
  const metadata = await sharp(served).metadata();
  const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const pointError = runtime.layer
    ? Math.hypot(
        runtime.layer.x - runtime.expectedPoint[0],
        runtime.layer.y - runtime.expectedPoint[1],
      )
    : Infinity;
  const detail = {
    ...runtime,
    asset,
    metadata: {
      width: metadata.width,
      height: metadata.height,
      hasAlpha: metadata.hasAlpha,
    },
    servedSha256: sha256(served),
    localSha256: sha256(local),
    pointError,
    sortRule: 'layer.z equals its world foot y; actors continue using foot y',
  };
  report.brazier = detail;
  check(
    'brazier-visible-asset-and-foot-layer',
    !!runtime.layer &&
      pointError < 0.01 &&
      runtime.layer.z === runtime.layer.y &&
      !runtime.centerWalkable &&
      runtime.textures.expected === 56 &&
      runtime.textures.missing.length === 0 &&
      asset?.anchor.x === 10.5 &&
      asset?.anchor.y === 20 &&
      metadata.width === 21 &&
      metadata.height === 21 &&
      metadata.hasAlpha &&
      detail.servedSha256 === detail.localSha256,
    detail,
  );
  await camera(page, runtime.expectedPoint, 1);
  await shot(
    page,
    '07-brazier-1x',
    'V4 PROP AT 1 WORLD-PIXEL SCALE',
    'Accepted 21px charcoal stove; layer and collider share the foot point',
  );
  await camera(page, runtime.expectedPoint, 2.5);
  await shot(
    page,
    '08-brazier-closeup',
    'V4 PROP DETAIL / PLACEMENT FIXTURE',
    'Charcoal stove anchor (10.5,20); foot-y sorting; enlarged view',
  );
}
async function collisionOverlay(page, name, center, zoom) {
  await camera(page, center, zoom);
  const grid = await page.evaluate(() => {
    const source = document.querySelector('canvas');
    const rect = source.getBoundingClientRect();
    const cam = window.__camera.get();
    const ratio = rect.width / source.clientWidth;
    const documentZoom = parseFloat(document.documentElement.style.zoom) || 1;
    const dpr = window.devicePixelRatio;
    const overlay = document.createElement('canvas');
    overlay.id = 'batch5-collision-overlay';
    overlay.width = Math.ceil(rect.width * dpr);
    overlay.height = Math.ceil(rect.height * dpr);
    overlay.style.cssText = `position:fixed;left:${rect.x / documentZoom}px;top:${rect.y / documentZoom}px;width:${rect.width / documentZoom}px;height:${rect.height / documentZoom}px;z-index:99990;pointer-events:none`;
    document.body.append(overlay);
    const ctx = overlay.getContext('2d');
    ctx.scale(dpr, dpr);
    const project = ([x, y]) => [
      (rect.width / 2 + (x - cam.x) * cam.zoom) * ratio,
      (rect.height / 2 + (y - cam.y) * cam.zoom) * ratio,
    ];
    const inside = ([x, y], polygon) => {
      let hit = false;
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const a = polygon[i],
          b = polygon[j];
        if (
          a[1] > y !== b[1] > y &&
          x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]
        )
          hit = !hit;
      }
      return hit;
    };
    const bodies = window.__worldV4.bodyPolygons;
    if (!Array.isArray(bodies)) throw Error('Missing bodyPolygons debug hook');
    let sampled = 0,
      walkable = 0,
      sampledBodyInterior = 0,
      sampledWalkableInsideBody = 0;
    const minX = cam.x - rect.width / 2 / cam.zoom;
    const maxX = cam.x + (rect.width / ratio - rect.width / 2) / cam.zoom;
    const minY = cam.y - rect.height / 2 / cam.zoom;
    const maxY = cam.y + (rect.height / ratio - rect.height / 2) / cam.zoom;
    ctx.fillStyle = '#2eff88aa';
    for (let y = Math.ceil(minY / 4) * 4; y <= maxY; y += 4)
      for (let x = Math.ceil(minX / 4) * 4; x <= maxX; x += 4) {
        sampled++;
        const inBody = bodies.some((body) => inside([x, y], body.polygon));
        const isWalkable = window.__world.walkable(x, y);
        if (inBody) sampledBodyInterior++;
        if (inBody && isWalkable) sampledWalkableInsideBody++;
        if (isWalkable) {
          walkable++;
          const [sx, sy] = project([x, y]);
          ctx.fillRect(sx - 0.65, sy - 0.65, 1.3, 1.3);
        }
      }
    for (const body of bodies) {
      const points = body.polygon.map(project);
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.strokeStyle = '#ff477b';
      ctx.lineWidth = 2;
      ctx.stroke();
      const cx = points.reduce((n, p) => n + p[0], 0) / points.length;
      const cy = points.reduce((n, p) => n + p[1], 0) / points.length;
      ctx.font = '14px monospace';
      ctx.fillStyle = '#101923df';
      ctx.fillRect(cx - 4, cy - 17, body.id.length * 9 + 8, 22);
      ctx.fillStyle = '#ffccd9';
      ctx.fillText(body.id, cx, cy);
    }
    return {
      sampleSpacingWorldPx: 4,
      sampled,
      walkable,
      sampledBodyInterior,
      sampledWalkableInsideBody,
      camera: cam,
      projectedBy:
        'actual canvas bounds/clientWidth ratio and camera transform',
      bodyPolygons: bodies,
      bridgeClearance: window.__worldV4.bridgeClearance,
      limitation:
        'Measured collision outlines and 4px runtime walkable samples only; zero sampled interior points does not establish full-pixel art acceptance.',
    };
  });
  report.collisionOverlays ??= [];
  report.collisionOverlays.push({ name, ...grid });
  check(
    `grid-sampled-collision-consistency-${name}`,
    grid.sampledBodyInterior > 0 && grid.sampledWalkableInsideBody === 0,
    { ...grid, bodyPolygons: undefined, bridgeClearance: undefined },
  );
  await shot(
    page,
    `collision-${name}`,
    'MEASURED COLLISION OUTLINES + 4px RUNTIME WALKABLE GRID',
    'Green = runtime walkable; pink = measured body polygons; discrete samples are not full-pixel art acceptance',
  );
  await page.evaluate(() =>
    document.querySelector('#batch5-collision-overlay')?.remove(),
  );
}
async function staticEvidence() {
  const { page, context } = await open('v4', 'static-fixture', true);
  await freeze(page);
  const geometry = await page.evaluate(() => ({
    slots: window.__world.slots,
    spots: window.__worldV4.spots,
    towerRequested: [2812.9, 740.8],
    towerNearest: window.__world.nearestWalkable([2812.9, 740.8]),
  }));
  report.geometry = geometry;
  const slot = (id) => geometry.slots.find((s) => s.id === id).entrance;
  const spot = (id) => geometry.spots.find((s) => s.id === id).point;
  const uv = async (u, v) =>
    page.evaluate(([u, v]) => window.__worldV4.uv(u, v), [u, v]);
  let scenes = [
    {
      name: '01-dorm',
      center: [2490, 1130],
      point: slot('B_DORM'),
      zoom: 1.25,
      label: '居舍门前 / same requested point and camera',
    },
    {
      name: '02-hall',
      center: [2110, 780],
      point: slot('B_HALL'),
      zoom: 1.25,
      label: '主殿门前 / same requested point and camera',
    },
    {
      name: '03-wooden-dummy',
      center: await uv(36.2, 14.5),
      point: spot('S_SWORD_1'),
      zoom: 1.6,
      label: '木人桩 / same requested point and camera',
    },
    {
      name: '04-herb-field',
      center: await uv(35.1, 5.0),
      point: slot('B_GARDEN'),
      zoom: 1.35,
      label: '药田入口 / same requested point and camera',
    },
    {
      name: '05-east-alchemy-room',
      center: [4190, 1450],
      point: await uv(49.91, -6.85),
      zoom: 1.6,
      label: '东台丹房 / same requested point and camera',
    },
    {
      name: '06-east-furnace',
      center: [4350, 1580],
      point: spot('E_ALCH_FRONT'),
      zoom: 1.8,
      label: '东台丹炉 / same requested point and camera',
    },
  ];
  if (phase !== comparePhase) {
    const baseline = JSON.parse(
      await readFile(
        `${out}/evidence/${comparePhase}-browser-report.json`,
        'utf8',
      ),
    );
    if (!baseline.sceneDefinitions)
      throw Error(
        'Baseline needs a run with saved sceneDefinitions before paired screenshots.',
      );
    scenes = baseline.sceneDefinitions;
  }
  report.sceneDefinitions = scenes;
  for (const scene of scenes) {
    await freeze(page);
    const actual = await page.evaluate(({ point }) => {
      const park = window.__worldV4.spots.find(
        (s) => s.id === 'S_SOCIAL_1',
      ).point;
      for (const m of window.__worldV4.motionState())
        window.__motionDebug.place(m.id, m.id === 'd0' ? point : park, 'talk');
      return window.__worldV4.motionState().find((m) => m.id === 'd0');
    }, scene);
    await camera(page, scene.center, scene.zoom);
    const state = await shot(
      page,
      scene.name,
      'FIXED-CLOCK PLACEMENT FIXTURE',
      scene.label,
    );
    report.checks.push({
      name: `closeup-${scene.name}`,
      pass: true,
      detail: { requested: scene.point, actual, grounding: state.grounding },
    });
    if (phase !== comparePhase) {
      const actor = state.grounding?.find((g) => g.id === 'd0');
      const distance = (a, b) =>
        a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Infinity;
      const measuredBodyHeight = actor?.spriteScale
        ? Math.abs(actor.spriteScale[1]) * 169
        : null;
      const framePixels = actor ? await measureFrame(page, actor.frame) : null;
      const currentFrameHeight =
        actor?.spriteScale && framePixels
          ? (actor.spriteAnchor[1] * framePixels.height - framePixels.top) *
            Math.abs(actor.spriteScale[1])
          : null;
      const standingFrame = /-(stand|walk)-\d+\.webp$/.test(actor?.frame ?? '');
      check(
        `grounding-${scene.name}`,
        !!actor &&
          standingFrame &&
          actor.spriteVisible &&
          actor.groupAlpha > 0 &&
          Math.abs(measuredBodyHeight - 46) < 0.01 &&
          currentFrameHeight >= 45 &&
          currentFrameHeight <= 47 &&
          distance(actor.worldFoot, actor.spriteFoot) < 0.01 &&
          distance(actor.worldFoot, actor.shadow?.center) < 0.01 &&
          distance(actor.worldFoot, actor.ring?.center) < 0.01 &&
          actor.shadow.configuredCenterOpacity > 0 &&
          actor.shadow.configuredCenterOpacity < 0.5 &&
          actor.ring.outline &&
          actor.ring.localAlpha < 0.3,
        {
          actor,
          measuredBodyHeight,
          currentFrameHeight,
          framePixels,
          measurement:
            'Actual sprite scale × 169 source-pixel standard, plus downloaded current frame alpha>128 top-to-actual-anchor measurement; targetStandingHeight is metadata only. Standing/walk frames only, never seated poses.',
        },
      );
    }
  }
  if (phase !== comparePhase) await brazierEvidence(page);
  const roofSamples = [
    { name: 'hall-left-roof', point: [2002, 474] },
    { name: 'hall-right-roof', point: [2454, 602] },
    { name: 'alchemy-room-left-roof', point: [4198, 1382] },
    { name: 'alchemy-room-right-roof', point: [4274, 1450] },
    { name: 'furnace-upper-body', point: [4398, 1514] },
    { name: 'furnace-right-body', point: [4474, 1602] },
  ];
  report.roofSamples = [];
  for (const entry of roofSamples) {
    const result = await page.evaluate(({ point }) => {
      const walkable = window.__world.walkable(...point);
      const nearest = window.__world.nearestWalkable(point);
      const actual = window.__motionDebug.place('d0', point, 'talk');
      return {
        requested: point,
        walkable,
        nearest,
        actual,
        actualWalkable: window.__world.walkable(...actual),
        displacement: Math.hypot(actual[0] - point[0], actual[1] - point[1]),
      };
    }, entry);
    report.roofSamples.push({ ...entry, ...result });
    const expected =
      phase === 'baseline'
        ? result.walkable && result.displacement < 0.01
        : !result.walkable &&
          result.displacement > 0.1 &&
          result.actualWalkable;
    check(`roof-sample-${entry.name}`, expected, result);
    await camera(page, entry.point, 1.8);
    await shot(
      page,
      `roof-${entry.name}`,
      'REQUESTED-POINT FIXTURE / ACTUAL nearestWalkable',
      `${entry.name}; requested ${entry.point.join(',')}; actual ${result.actual.join(',')}`,
    );
  }
  const state = await sample(page);
  check(
    'static-textures',
    state.textures.missing.length === 0 && state.fallbacks === 0,
    { textures: state.textures, fallbacks: state.fallbacks },
  );
  check(
    'grounding-debug-presence',
    phase === 'baseline' || state.grounding !== null,
    {
      available: state.grounding !== null,
      note: 'Baseline has no new grounding hook.',
    },
  );
  if (phase !== comparePhase) {
    await collisionOverlay(page, 'hall', [2200, 790], 0.95);
    await collisionOverlay(page, 'dorm', [2580, 1110], 1.25);
    await collisionOverlay(page, 'east-platform', [4270, 1510], 1.5);
  }
  await context.close();
}
async function routesEvidence() {
  const { page, context } = await open('v4', 'real-clock-directed-routes');
  await freeze(page);
  report.routes = [];
  for (const name of ['south-bridge', 'east-bridge', 'tower-back-trail']) {
    const route = await page.evaluate((name) => {
      const slot = (id) =>
        window.__world.slots.find((s) => s.id === id).entrance;
      const spot = (id) =>
        window.__worldV4.spots.find((s) => s.id === id).point;
      const from =
        name === 'south-bridge'
          ? window.__worldV4.uv(30.262, 7.761)
          : name === 'east-bridge'
            ? window.__worldV4.uv(43.76, -4.3)
            : slot('B_HALL');
      const to =
        name === 'south-bridge'
          ? spot('S_SWORD_1')
          : name === 'east-bridge'
            ? spot('E_ALCH_FRONT')
            : window.__world.nearestWalkable([2812.9, 740.8]);
      const route = window.__motionDebug.route('d0', from, to);
      let sampledPoints = 0;
      const invalid = [];
      route.path.slice(1).forEach((b, i) => {
        const a = route.path[i];
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
        for (let j = 0; j <= n; j++) {
          const point = [
            a[0] + ((b[0] - a[0]) * j) / n,
            a[1] + ((b[1] - a[1]) * j) / n,
          ];
          sampledPoints++;
          if (!window.__world.walkable(...point) && invalid.length < 12)
            invalid.push(point);
        }
      });
      return { ...route, sampledPoints, invalid };
    }, name);
    await camera(page, route.from, name === 'tower-back-trail' ? 1.1 : 1.5);
    const before = await sample(page);
    await page.waitForTimeout(1600);
    const after = await sample(page);
    const actorBefore = before.actors.find((d) => d.id === 'd0');
    const actorAfter = after.actors.find((d) => d.id === 'd0');
    const travelled = Math.hypot(
      actorAfter.x - actorBefore.x,
      actorAfter.y - actorBefore.y,
    );
    const result = {
      name,
      ...route,
      observedMs: after.perf - before.perf,
      travelled,
      before,
      after,
      arrivalClaimed: false,
    };
    report.routes.push(result);
    check(
      `real-route-${name}`,
      route.path.length >= 2 && route.invalid.length === 0 && travelled > 2,
      {
        duration: route.duration,
        pathPoints: route.path.length,
        sampledPoints: route.sampledPoints,
        invalid: route.invalid,
        observedMs: result.observedMs,
        travelled,
      },
    );
    await shot(
      page,
      `route-${name}`,
      'REAL-CLOCK DIRECTED ROUTE / NO SEEK',
      `${name}; path ${route.path.length} points; observed ${result.observedMs.toFixed(0)}ms; arrived not asserted`,
    );
  }
  await context.close();
}
async function naturalSmoke() {
  const { page, context } = await open('v4', 'natural-smoke');
  const before = await sample(page);
  await page.waitForTimeout(12000);
  const after = await sample(page);
  report.naturalSmoke = {
    before,
    after,
    observationMs: after.perf - before.perf,
    fixtureMutations: [],
  };
  check('natural-simulation-advances', after.tick > before.tick, {
    beforeTick: before.tick,
    afterTick: after.tick,
    observationMs: report.naturalSmoke.observationMs,
  });
  check(
    'natural-textures',
    after.textures.missing.length === 0 && after.fallbacks === 0,
    { textures: after.textures, fallbacks: after.fallbacks },
  );
  await shot(
    page,
    'natural-smoke',
    'NATURAL REAL-CLOCK SMOKE',
    `tick ${before.tick} -> ${after.tick}; no reset/freeze/advance/place/seek`,
  );
  await context.close();
}

try {
  for (const run of [staticEvidence, routesEvidence, naturalSmoke]) {
    try {
      await run();
    } catch (error) {
      report.checks.push({ name: run.name, pass: false, error: error.stack });
      console.error(`${run.name}: ${error.stack}`);
    }
  }
  check('no-page-errors', report.errors.length === 0, report.errors);
  check('no-http-errors', report.httpErrors.length === 0, report.httpErrors);
  check(
    'no-failed-requests',
    report.failedRequests.length === 0,
    report.failedRequests,
  );
  report.pass = report.checks.every((c) => c.pass);
  if (!report.pass) process.exitCode = 1;
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(
    `${out}/evidence/${phase}-browser-report.json`,
    JSON.stringify(report, null, 2),
  );
  await Promise.allSettled(contexts.map((context) => context.close()));
  await browser.close();
}
